import type { BrowserServer, Process, Sandbox, Wasmer } from "@wasmer/sdk/browser";

/**
 * Runs a Vite template in the browser with the Wasmer JavaScript SDK:
 * a WASIX sandbox with Edge.js (a Node.js-compatible runtime, which ships
 * npm/pnpm) gets the template's files under /workspace and runs
 * `.playground/start.cjs` (scripts/sandbox/start.cjs) — install, then the
 * Vite dev server — whose port is exposed to an iframe through Wasmer's
 * managed HTTP host.
 */

/** The SDK's browser build, self-hosted by scripts/prepare-runtimes.mjs. */
const SDK_URL = "/runtimes/wasmer/dist/index.js";
/** Pinned so every visit resolves the same package. */
const EDGEJS_PACKAGE = "wasmer/edgejs@=0.2.5";
const DEV_SERVER_PORT = 5173;
/** Where `files` land in the sandbox, and the start script's working directory. */
const WORKSPACE = "/workspace";
/** Installing a framework's dependencies can take a while on a slow network. */
const START_TIMEOUT_MS = 10 * 60_000;

type Sdk = typeof import("@wasmer/sdk/browser");
let sdkPromise: Promise<Sdk> | null = null;

function loadSdk(): Promise<Sdk> {
  // A native import, not bundled: the SDK finds its worker and wasm next to
  // itself through import.meta.url.
  sdkPromise ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ SDK_URL);
  return sdkPromise;
}

export type SandboxPhase = "downloading" | "installing" | "starting" | "ready" | "error";

export interface SandboxEvents {
  onPhase: (phase: SandboxPhase, detail?: string) => void;
  onLog: (line: string, stream: "stdout" | "stderr") => void;
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: matching terminal escape codes is the point.
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;

export class TemplateSandbox {
  #wasmer: Wasmer;
  #sandbox: Sandbox;
  #process: Process | null = null;
  #server: BrowserServer | null = null;
  #disposed = false;

  private constructor(wasmer: Wasmer, sandbox: Sandbox) {
    this.#wasmer = wasmer;
    this.#sandbox = sandbox;
  }

  /** Creates the sandbox (downloading Edge.js on first use). */
  static async create(
    files: Record<string, string | Uint8Array>,
    events: SandboxEvents,
  ): Promise<TemplateSandbox> {
    const { Wasmer } = await loadSdk();
    const wasmer = new Wasmer();
    try {
      const sandbox = await wasmer.sandboxes.create({
        packages: [EDGEJS_PACKAGE],
        // Virtual localhost + HTTP ingress for the preview; no outbound TCP
        // (npm goes through the start script's fetch bridge instead).
        network: { mode: "http" },
        files,
        env: { HOME: "/tmp", FORCE_COLOR: "0" },
        onPackageProgress: ({ download }) => {
          if (download.percent !== null) {
            events.onPhase("downloading", `${Math.round(download.percent)}%`);
          }
        },
      });
      return new TemplateSandbox(wasmer, sandbox);
    } catch (error) {
      await wasmer.close().catch(() => {});
      throw error;
    }
  }

  /** Installs dependencies and starts Vite; resolves with the preview server. */
  async start(events: SandboxEvents): Promise<BrowserServer> {
    events.onPhase("installing");
    const process = await this.#sandbox
      .command("node", [".playground/start.cjs"], { cwd: WORKSPACE })
      .spawn({ stdin: "closed", stdout: "pipe", stderr: "pipe" });
    this.#process = process;

    const pump = async (
      stream: AsyncIterable<string> | undefined,
      kind: "stdout" | "stderr",
    ) => {
      if (!stream) return;
      for await (const raw of stream) {
        const line = raw.replace(ANSI, "");
        if (line.includes("[playground] Starting Vite")) events.onPhase("starting");
        events.onLog(line, kind);
      }
    };
    void pump(process.stdout?.lines(), "stdout");
    void pump(process.stderr?.lines(), "stderr");

    const exited = process.wait().then((result) => {
      const message = `The dev server stopped (exit code ${result.exitCode}). See the terminal.`;
      // After the preview is up, report the exit as a phase change instead.
      if (this.#server && !this.#disposed) events.onPhase("error", message);
      throw new Error(message);
    });
    exited.catch(() => {});
    const server = await Promise.race([
      this.#sandbox.ports.expose(DEV_SERVER_PORT, { timeoutMs: START_TIMEOUT_MS }),
      exited,
    ]);
    if (this.#disposed) {
      await server.close().catch(() => {});
      throw new Error("Sandbox closed");
    }
    this.#server = server;
    events.onPhase("ready");
    return server;
  }

  /** Writes a file into /workspace; Vite's polling watcher picks it up. */
  async writeFile(path: string, content: string): Promise<void> {
    if (this.#disposed) return;
    const file = `${WORKSPACE}/${path}`;
    const dir = file.slice(0, file.lastIndexOf("/"));
    if (dir !== WORKSPACE) await this.#sandbox.fs.mkdir(dir, { recursive: true });
    await this.#sandbox.fs.writeText(file, content);
    // A write from the host keeps the file's mtime, and Vite's polling
    // watcher (chokidar) only reports a change when the mtime moves: touch
    // the file from inside the sandbox.
    await this.#sandbox.command("touch", ["-m", file]).run({ check: false });
  }

  async dispose(): Promise<void> {
    if (this.#disposed) return;
    this.#disposed = true;
    await this.#server?.close().catch(() => {});
    await this.#process?.kill().catch(() => {});
    await this.#sandbox.close().catch(() => {});
    await this.#wasmer.close().catch(() => {});
  }
}
