import type { KernelMessage, Vivari } from "@vivari/core";
import { useSyncExternalStore } from "react";
import type { LanguageDef, ProjectFile } from "../languages";
import type { DiskChange } from "../project-files";
import { boot, bootErrorMessage } from "./engine";
import { Project } from "./project";

/** What the preview has to show. */
export type VmStatus =
  | { phase: "booting" | "installing" | "starting" }
  | { phase: "ready"; port: number; url: string; reloads: number }
  | { phase: "stopped" | "failed"; message: string };

let status: VmStatus = { phase: "booting" };
const listeners = new Set<() => void>();
function setStatus(next: VmStatus) {
  status = next;
  for (const l of listeners) l();
}
export function useVmStatus(): VmStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => status,
  );
}

const WRITE_MS = 300;
/** A program that ignores Ctrl+C this long is killed with its shell. */
const INTERRUPT_MS = 3000;
/** A server that restarts is back within this; one that crashed may not be. */
const RESTART_MS = 5000;
/** node --watch (and bun, see vivari-patches.mjs), then nest with a type error. */
const WATCHER_WAITS =
  /(Completed|Failed) running .+Waiting for file changes|Found [1-9]\d* errors?\. Watching for file changes/;
const CTRL_C = "\x03";
const dim = (text: string) => `\x1b[2m${text}\x1b[0m`;

interface SessionOptions {
  lang: LanguageDef;
  /** "⌘ + Enter" or "Ctrl + Enter". */
  runKeys: string;
  size: { cols: number; rows: number };
  /** The editor's files right now, and its empty folders (see Project). */
  files: () => ProjectFile[];
  onDisk: (changes: DiskChange[]) => void;
  /** How often the user pressed Reset. */
  resets: () => number;
  onOutput: (text: string) => void;
  /** Empties the terminal but for the line with the prompt. */
  onClear: () => void;
  /** A command runs, or the shell is back at its prompt. */
  onBusy: (busy: boolean) => void;
}

let count = 0;
/** Resolves when the previous project's programs are gone, so ports are free. */
let previous: Promise<unknown> = Promise.resolve();
let pythonLoaded = false;

/** One language's project in the VM: its directory, its shell, and its server. */
export class Session {
  private readonly id = `t${++count}`;
  private readonly web: boolean;
  private vm: Vivari | null = null;
  private project: Project | null = null;
  private opened: Promise<boolean> | null = null;
  private offs: (() => void)[] = [];
  private shell = false;
  private busy = false;
  private closed = false;
  private announcePython = false;
  /** Counts launches: an older one stops where it is. */
  private launches = 0;
  private atPrompt: (() => void)[] = [];
  /** The folder the prompt names.
   * shortcut: a folder inside the project with the project's own name looks the same;
   * ask the shell for its whole path if that turns out to matter. */
  private folder = "";
  private writeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly o: SessionOptions) {
    this.web = o.lang.kind === "web";
    setStatus({ phase: "booting" });
    void this.start().then((ok) => {
      if (ok && this.web) return this.launch();
    });
  }

  /** Boots and opens the shell; false when that failed or nobody waits any more. */
  private start(): Promise<boolean> {
    this.opened ??= this.open().catch((err) => {
      this.opened = null;
      if (this.closed) return false;
      const message = bootErrorMessage(err);
      setStatus({ phase: "failed", message });
      this.o.onOutput(`\r\n${message}\r\n`);
      return false;
    });
    return this.opened;
  }

  private async open(): Promise<boolean> {
    const { lang, files, onDisk, onOutput, resets } = this.o;
    onOutput(dim("Starting…"));
    const vm = await boot();
    await previous;
    if (this.closed) return false;
    this.vm = vm;
    this.project?.close();
    this.project = new Project(vm, `/home/${lang.slug}`, files, onDisk, resets);
    await this.project.open();
    if (this.closed) return false;
    this.listen(vm);
    const prompt = this.nextPrompt();
    this.openShell();
    await prompt;
    return !this.closed;
  }

  private listen(vm: Vivari) {
    const mine = (type: string, handle: (m: KernelMessage) => void) =>
      this.offs.push(
        vm.internal.on(type, (m) => {
          if (m.terminalId === this.id) handle(m);
        }),
      );
    mine("term-out", (m) => this.output(m.chunk as string));
    mine("term-awaiting", (m) => this.setBusy(!m.waiting));
    mine("term-exit", () => {
      this.setBusy(false);
      this.openShell();
    });
    this.offs.push(
      vm.on("server-ready", (port, url) => {
        if (this.web && status.phase !== "ready")
          setStatus({ phase: "ready", port, url, reloads: 0 });
      }),
      // A restarting server comes back; one that ended brings the prompt back.
      vm.on("port", (port, kind) => {
        if (kind !== "close" || status.phase !== "ready" || status.port !== port) return;
        const restarting = { phase: "starting" } as const;
        setStatus(restarting);
        setTimeout(() => {
          if (status === restarting)
            setStatus({
              phase: "stopped",
              message:
                "The server stopped. The terminal says why, and the page comes back when the server does.",
            });
        }, RESTART_MS);
      }),
    );
  }

  private output(text: string) {
    const { onOutput, runKeys } = this.o;
    if (text.startsWith("Vivari shell")) {
      // Our own first line instead of the shell's.
      const hint = `Press Run (${runKeys}) to run your code, or type a command.`;
      onOutput(`\x1bc${this.web ? "" : dim(`${hint}\r\n`)}`);
      return;
    }
    onOutput(text);
    // A server under --watch that ended at once: the watcher goes on, so no prompt
    // comes back. A slow one says nothing like this.
    if (this.web && status.phase === "starting" && WATCHER_WAITS.test(text))
      setStatus({
        phase: "stopped",
        message:
          "The server stopped. The terminal says why. It starts again when you change a file.",
      });
    // The prompt itself: now the terminal is ready for the next command.
    if (!text.endsWith("$\x1b[0m ")) return;
    this.folder = text.slice(text.lastIndexOf("\x1b[36m") + 5, -6);
    for (const go of this.atPrompt.splice(0)) go();
  }

  private setBusy(busy: boolean) {
    this.busy = busy;
    this.o.onBusy(busy);
    if (busy && this.announcePython) {
      this.announcePython = false;
      this.o.onOutput(dim("Loading Python. Only the first run takes this long.\r\n"));
    }
    if (!busy && this.web && (status.phase === "starting" || status.phase === "ready"))
      setStatus({
        phase: "stopped",
        message: "The server is not running. The terminal says why.",
      });
  }

  private openShell() {
    this.shell = true;
    this.vm?.internal.post("term-open", {
      terminalId: this.id,
      cwd: this.project?.dir,
      winsize: this.o.size,
    });
  }

  private nextPrompt(): Promise<void> {
    return new Promise((resolve) => this.atPrompt.push(resolve));
  }

  /** Ends what runs (or the half-typed line) and waits for the prompt. */
  private async interrupt() {
    const prompt = this.nextPrompt();
    this.input(CTRL_C);
    const timer = setTimeout(
      () => this.vm?.internal.post("term-close", { terminalId: this.id }),
      INTERRUPT_MS,
    );
    await prompt;
    clearTimeout(timer);
  }

  private async command(text: string) {
    const done = this.nextPrompt();
    this.input(`${text}\r`);
    await done;
  }

  /** Whether package.json lists a package that node_modules does not have.
   * shortcut: a changed version number alone is not noticed, the user has to type
   * npm install; compare versions here if that turns out to be common. */
  private async needsInstall(): Promise<boolean> {
    const source = this.o.files().find((f) => f.path === "package.json");
    if (!this.vm || !this.project || !source) return false;
    try {
      const { dependencies, devDependencies } = JSON.parse(source.content);
      const names = Object.keys({ ...dependencies, ...devDependencies });
      if (!names.length) return false;
      await this.vm.ensureDeps(this.project.dir);
      // npm writes this file last, so an interrupted install doesn't have it.
      const lock = await this.vm.fs.readFile(
        `${this.project.dir}/node_modules/.package-lock.json`,
        "utf-8",
      );
      const { packages } = JSON.parse(lock);
      return names.some((name) => !packages[`node_modules/${name}`]);
    } catch {
      return true;
    }
  }

  /** Installs what is missing, then types the project's command. */
  private async launch() {
    const launch = ++this.launches;
    const outdated = () => this.closed || launch !== this.launches;
    const { lang, onClear } = this.o;
    if (this.web) setStatus({ phase: "installing" });
    await this.project?.push();
    await this.interrupt();
    // After a cd in the terminal.
    if (!outdated() && this.folder !== lang.slug) await this.command("cd ~");
    if (outdated()) return;
    onClear();
    if (await this.needsInstall()) {
      if (outdated()) return;
      await this.command(lang.install ?? "npm install");
      const missing = await this.needsInstall();
      if (outdated()) return;
      if (missing) {
        if (this.web)
          setStatus({
            phase: "stopped",
            message: "Installing the packages did not finish. The terminal says why.",
          });
        return;
      }
    }
    if (outdated()) return;
    if (this.web) setStatus({ phase: "starting" });
    if (lang.slug === "python" && !pythonLoaded) {
      pythonLoaded = true;
      this.announcePython = true;
    }
    this.input(`${lang.run}\r`);
  }

  /** The Run button. */
  async run() {
    // Opening a web project starts it, so there is nothing to add to that.
    if (this.web && /booting|installing/.test(status.phase)) return;
    if (status.phase === "failed") setStatus({ phase: "booting" });
    if (!(await this.start())) return;
    if (status.phase !== "ready") return this.launch();
    await this.project?.push();
    setStatus({ ...status, reloads: status.reloads + 1 });
  }

  /** The Stop button. */
  stop() {
    this.launches++;
    if (this.busy) void this.interrupt();
  }

  /** Keys typed in the terminal. */
  input(chunk: string) {
    this.vm?.internal.post("term-input", { terminalId: this.id, chunk });
  }

  resize(cols: number, rows: number) {
    this.o.size = { cols, rows };
    this.vm?.internal.post("term-resize", { terminalId: this.id, cols, rows });
  }

  /** The editor's files changed: they reach the disk shortly after. */
  filesChanged() {
    clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => void this.project?.push(), WRITE_MS);
  }

  close() {
    const { vm, project, id } = this;
    this.closed = true;
    clearTimeout(this.writeTimer);
    for (const off of this.offs) off();
    for (const go of this.atPrompt.splice(0)) go();
    project?.close();
    if (!vm || !this.shell) return;
    previous = new Promise((resolve) => {
      const off = vm.internal.on("term-exit", (m) => {
        if (m.terminalId !== id) return;
        off();
        resolve(null);
      });
      vm.internal.post("term-close", { terminalId: id });
    });
  }
}
