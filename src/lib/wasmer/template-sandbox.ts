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
/** Getting the runtime (SDK, Edge.js ≈ 90 MB on first visit) gives up when
 * nothing moves for this long — a hang, not a slow network. */
const STALL_TIMEOUT_MS = 3 * 60_000;
/** How often a stalled step reports that it is still waiting. */
const STALL_NOTICE_MS = 20_000;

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
  onLog: (line: string, stream: "stdout" | "stderr" | "system") => void;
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
    if (!supportsWasmExnref()) {
      throw new Error(
        "This browser can't run Edge.js: it needs WebAssembly exception handling with exnref " +
          "(Chrome or Edge 137+, Firefox 131+, Safari 18.4+). Update your browser and reload.",
      );
    }
    const watchdog = new Watchdog(events);
    let wasmer: Wasmer | null = null;
    try {
      watchdog.step("Loading the Wasmer SDK…");
      const { Wasmer } = await watchdog.guard(loadSdk());

      watchdog.step("Starting the WebAssembly runtime…");
      wasmer = new Wasmer();
      await watchdog.guard(wasmer.ready());

      watchdog.step(`Fetching ${EDGEJS_PACKAGE} (cached after the first visit)…`);
      let lastPhase = "";
      let lastLoggedTenth = -1;
      const sandbox = await watchdog.guard(
        wasmer.sandboxes.create({
          packages: [EDGEJS_PACKAGE],
          // Virtual localhost + HTTP ingress for the preview; no outbound TCP
          // (npm goes through the start script's fetch bridge instead).
          network: { mode: "http" },
          files,
          env: { HOME: "/tmp", FORCE_COLOR: "0" },
          signal: watchdog.signal,
          onPackageProgress: ({ phase, download, packages }) => {
            const { downloadedBytes, totalBytes, percent } = download;
            const progressKey = `${phase}:${downloadedBytes}`;
            watchdog.progress(progressKey);
            const size = totalBytes
              ? `${mb(downloadedBytes)} / ${mb(totalBytes)} MB`
              : `${mb(downloadedBytes)} MB`;
            if (phase === "downloading") {
              events.onPhase(
                "downloading",
                percent !== null ? `${Math.round(percent)}% · ${size}` : size,
              );
              const tenth = percent !== null ? Math.floor(percent / 10) : -1;
              if (tenth > lastLoggedTenth) {
                lastLoggedTenth = tenth;
                events.onLog(
                  `Downloading… ${Math.round(percent ?? 0)}% (${size})`,
                  "system",
                );
              }
            } else {
              events.onPhase(
                "downloading",
                phase === "loading" ? "· loading" : `· ${phase}`,
              );
            }
            if (phase !== lastPhase) {
              lastPhase = phase;
              const cached = packages.filter((p) => p.cached).length;
              if (phase === "loading" || phase === "ready") {
                events.onLog(
                  `Packages ${phase === "ready" ? "ready" : "downloaded, loading"}` +
                    (cached
                      ? ` (${cached}/${packages.length} from the browser cache)`
                      : ""),
                  "system",
                );
              }
            }
          },
        }),
      );
      return new TemplateSandbox(wasmer, sandbox);
    } catch (error) {
      await wasmer?.close().catch(() => {});
      throw watchdog.explain(error);
    } finally {
      watchdog.stop();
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

/**
 * Edge.js is compiled with WebAssembly exception handling in its final form
 * (`exnref`, `try_table`). Older engines fail only when the command is
 * compiled, after a ~90 MB download ("invalid value type 'exn'"), so check
 * first with a tiny module that uses both.
 */
function supportsWasmExnref(): boolean {
  // (module (func (local exnref) try_table end))
  // biome-ignore format: one row per module section.
  const module = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // magic, version
    0x01, 0x04, 0x01, 0x60, 0x00, 0x00, // type: () -> ()
    0x03, 0x02, 0x01, 0x00, // one function of type 0
    0x0a, 0x0a, 0x01, 0x08, // code: one body, 8 bytes
    0x01, 0x01, 0x69, // one local of type exnref
    0x1f, 0x40, 0x00, 0x0b, // try_table (no catches) end
    0x0b, // end
  ]);
  try {
    return WebAssembly.validate(module);
  } catch {
    return false;
  }
}

function mb(bytes: number): string {
  return (bytes / 1_000_000).toFixed(1);
}

/**
 * Notices when getting the runtime stops moving: says so in the terminal
 * every STALL_NOTICE_MS, and after STALL_TIMEOUT_MS without progress aborts
 * with an error that names the step, instead of spinning forever.
 */
class Watchdog {
  #events: SandboxEvents;
  #abort = new AbortController();
  #label = "";
  #lastKey = "";
  #lastMove = Date.now();
  #timer: ReturnType<typeof setInterval>;
  #reject: ((error: Error) => void) | null = null;
  #stalled: Promise<never>;

  constructor(events: SandboxEvents) {
    this.#events = events;
    this.#stalled = new Promise<never>((_, reject) => {
      this.#reject = reject;
    });
    this.#stalled.catch(() => {});
    this.#timer = setInterval(() => this.#check(), STALL_NOTICE_MS);
  }

  get signal(): AbortSignal {
    return this.#abort.signal;
  }

  step(label: string) {
    this.#label = label.replace(/…$/, "");
    this.#lastMove = Date.now();
    this.#events.onLog(label, "system");
  }

  progress(key: string) {
    if (key === this.#lastKey) return;
    this.#lastKey = key;
    this.#lastMove = Date.now();
  }

  /** Resolves with `promise`, or rejects when the step stalls. */
  guard<T>(promise: Promise<T>): Promise<T> {
    return Promise.race([promise, this.#stalled]);
  }

  explain(error: unknown): Error {
    if (this.#abort.signal.aborted) {
      return new Error(
        `${this.#label} made no progress for ${STALL_TIMEOUT_MS / 60_000} minutes. ` +
          "Check your connection, try a normal (not private) window, or another browser (Chrome works), then press Restart.",
      );
    }
    return error instanceof Error ? error : new Error(String(error));
  }

  stop() {
    clearInterval(this.#timer);
  }

  #check() {
    const idle = Date.now() - this.#lastMove;
    if (idle >= STALL_TIMEOUT_MS) {
      this.stop();
      this.#abort.abort();
      this.#reject?.(new Error("stalled"));
      return;
    }
    if (idle < STALL_NOTICE_MS) return;
    this.#events.onLog(
      `Still waiting: ${this.#label} (no progress for ${Math.round(idle / 1000)} s)…`,
      "system",
    );
  }
}
