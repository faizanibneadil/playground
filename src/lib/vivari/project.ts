import type { Vivari } from "@vivari/core";
import type { ProjectFile } from "../languages";
import type { DiskChange } from "../project-files";

/** Folders that tools fill; they stay in the VM and never reach the editor. */
const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "build",
  "out",
  ".cache",
  ".vite",
  ".turbo",
  ".venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".nuxt",
  ".output",
  ".data",
  ".svelte-kit",
  ".astro",
  ".angular",
  ".vercel",
]);
const SKIP_FILES =
  /^(\..*_history|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|.*\.(pyc|tsbuildinfo)|.*\.timestamp-.*)$/;
/** Bigger files stay in the VM: the editor and the draft could not hold them. */
const MAX_BYTES = 512 * 1024;
/** All of a project's text, so that a program writing many files cannot fill the 5 MB
 * that the drafts of every language share. */
const MAX_TOTAL = 1.5 * 1024 * 1024;
const PULL_MS = 300;

/** Whether a changed file in the VM belongs in the editor, by its name. */
export function isSynced(path: string): boolean {
  const parts = path.split("/");
  return (
    !SKIP_FILES.test(parts[parts.length - 1]) && !parts.some((p) => SKIP_DIRS.has(p))
  );
}

/** The text of a file, or null when it isn't one the editor can show. What the editor
 * already holds (`mine`) always is. */
function textOf(bytes: Uint8Array, mine = ""): string | null {
  if (
    bytes.length <= mine.length * 3 &&
    new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes) === mine
  )
    return mine;
  if (bytes.length > MAX_BYTES || bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** An empty folder goes through here as a file with no text, named with a slash at the
 * end. */
const isFolder = (path: string) => path.endsWith("/");

/** By directory: the editor's files when this page last closed the project, once they
 * are written. */
const closedWith = new Map<string, Promise<Map<string, string> | undefined>>();

/** Keeps a project's directory in the VM and the editor's files the same, in both
 * directions. All disk access goes through one queue, so a read never sees half of
 * our own writes. */
export class Project {
  /** What is in the VM, as far as the editor is concerned. */
  private disk = new Map<string, string>();
  /** The editor's files when they were last pushed. */
  private seen = new Map<string, string>();
  /** Files the VM has and the editor can't hold: never written over. */
  private vmOnly = new Set<string>();
  private resetsSeen = 0;
  private opened = false;
  private closed = false;
  private queue: Promise<unknown> = Promise.resolve();
  private pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watcher: { close(): void } | null = null;

  private readonly vm: Pick<Vivari, "fs" | "export">;
  readonly dir: string;
  private readonly files: () => ProjectFile[];
  private readonly report: (changes: DiskChange[]) => void;
  /** How often the user pressed Reset. */
  private readonly resets: () => number;

  constructor(
    vm: Pick<Vivari, "fs" | "export">,
    dir: string,
    files: () => ProjectFile[],
    report: (changes: DiskChange[]) => void,
    resets = () => 0,
  ) {
    this.vm = vm;
    this.dir = dir;
    this.files = files;
    this.report = report;
    this.resets = resets;
  }

  /** Brings the directory and the editor's files together. The editor wins for text it
   * has; what only the VM has is taken over, unless the user removed it meanwhile. */
  async open() {
    const draft = new Map(this.files().map((f) => [f.path, f.content]));
    const last = await closedWith.get(this.dir);
    await this.vm.fs.mkdir(this.dir);
    const found = await this.vm.export(this.dir, { exclude: [...SKIP_DIRS] });
    if (this.closed) return;
    const now = new Map(this.files().map((f) => [f.path, f.content]));
    const changes: DiskChange[] = [];
    for (const { path, contents } of found.files) {
      if (!isSynced(path)) continue;
      const mine = draft.get(path);
      const text = textOf(contents, mine);
      if (
        text === null ||
        (mine === undefined && !this.fits(path, text, new Map([...draft, ...this.disk])))
      ) {
        this.vmOnly.add(path);
        if (mine === undefined) continue;
        this.seen.set(path, mine);
        changes.push({ path, content: null });
        continue;
      }
      this.disk.set(path, text);
      const untouched = now.get(path) === mine && this.resets() === 0;
      // Changed by a program just before this page closed the project.
      const newer = text !== mine && last?.get(path) === mine;
      if (untouched && (mine === undefined || newer)) {
        changes.push({ path, content: text });
        if (mine !== undefined) this.seen.set(path, mine);
      } else this.seen.set(path, text); // The push writes or removes it.
    }
    this.opened = true;
    void this.watch();
    if (changes.length) this.report(changes);
    await this.push();
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.watcher?.close();
    if (!this.opened) return;
    const written = this.push().then(
      () => this.seen,
      () => undefined,
    );
    closedWith.set(this.dir, written);
  }

  /** Writes the editor's changes since the last push. */
  async push(): Promise<void> {
    // open() has to look at the disk first, and ends with a push.
    if (!this.opened) return;
    return this.enqueue(async () => {
      const files = new Map(this.files().map((f) => [f.path, f.content]));
      const gone = new Set(this.seen.keys());
      if (this.resets() !== this.resetsSeen) {
        this.resetsSeen = this.resets();
        for (const path of [...this.disk.keys(), ...this.vmOnly]) gone.add(path);
        for (const path of this.vmOnly) this.disk.set(path, "");
        this.vmOnly.clear();
      }
      for (const path of gone)
        if (!files.has(path) && this.disk.delete(path))
          await this.remove(path, [...files.keys()]);
      for (const [path, content] of files) {
        if (this.seen.get(path) === content || this.disk.get(path) === content) continue;
        // Still on its way out of the editor.
        if (this.vmOnly.has(path) && this.seen.has(path)) continue;
        if (isFolder(path)) await this.vm.fs.mkdir(`${this.dir}/${path.slice(0, -1)}`);
        else await this.vm.fs.writeFile(`${this.dir}/${path}`, content);
        this.vmOnly.delete(path);
        this.disk.set(path, content);
      }
      this.seen = files;
    });
  }

  /** Whether the editor has room for this text. A file it already shows may grow
   * further, so that it does not vanish because others took the room. */
  private fits(path: string, text: string, held = this.disk): boolean {
    let total = text.length;
    for (const [p, t] of held) if (p !== path) total += t.length;
    return total <= MAX_TOTAL * (held.has(path) ? 2 : 1);
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const done = this.queue.then(work);
    this.queue = done.catch(() => {});
    return done;
  }

  /** Removes a file and the folders it leaves empty, but for those `kept` needs. */
  private async remove(path: string, kept: string[]) {
    if (!isFolder(path)) await this.vm.fs.rm(`${this.dir}/${path}`);
    for (let i = path.lastIndexOf("/"); i > 0; i = path.lastIndexOf("/", i - 1)) {
      if (kept.some((k) => k.startsWith(path.slice(0, i + 1)))) return;
      try {
        await this.vm.fs.rm(`${this.dir}/${path.slice(0, i)}`, { recursive: false });
      } catch {
        return; // Not empty.
      }
    }
  }

  private async watch() {
    const watcher = this.vm.fs.watch(this.dir);
    this.watcher = watcher;
    for await (const { path } of watcher) {
      const rel = path.slice(this.dir.length + 1);
      if (!rel || !isSynced(rel)) continue;
      this.pending.add(rel);
      this.timer ??= setTimeout(() => {
        this.timer = undefined;
        void this.pull().catch((err) => console.error(err));
      }, PULL_MS);
    }
  }

  /** Reports what programs changed, without our own writes. */
  private pull(): Promise<void> {
    return this.enqueue(async () => {
      const paths = [...this.pending];
      this.pending.clear();
      const changes: DiskChange[] = [];
      const before = new Map(this.disk);
      for (const path of paths) await this.read(path, changes);
      if (!changes.length) return;
      const editor = new Map(this.files().map((f) => [f.path, f.content]));
      // Typed since the last push: the editor's version is newer and goes out next.
      const mine = ({ path }: DiskChange) =>
        !this.vmOnly.has(path) &&
        editor.get(path) !== this.seen.get(path) &&
        editor.get(path) !== before.get(path);
      const news = changes.filter((c) => !mine(c));
      if (news.length) this.report(news);
      if (news.length < changes.length) void this.push();
    });
  }

  private async read(path: string, changes: DiskChange[]) {
    const { fs } = this.vm;
    const abs = `${this.dir}/${path}`;
    try {
      const stat = await fs.stat(abs);
      if (stat.isDirectory()) {
        const names = await fs.readdir(abs);
        for (const name of names)
          if (isSynced(name)) await this.read(`${path}/${name}`, changes);
        if (!names.length && !this.disk.has(`${path}/`)) {
          this.disk.set(`${path}/`, "");
          changes.push({ path: `${path}/`, content: "" });
        }
        return;
      }
      const old = this.disk.get(path);
      const text =
        old === undefined && stat.size > MAX_BYTES
          ? null
          : textOf(await fs.readFile(abs), old);
      if (text === null || !this.fits(path, text)) {
        this.vmOnly.add(path);
        if (this.disk.delete(path)) changes.push({ path, content: null });
        return;
      }
      this.vmOnly.delete(path);
      if (text === old) return;
      this.disk.set(path, text);
      changes.push({ path, content: text });
    } catch {
      // Gone: a file, or a folder with everything in it.
      for (const p of [...this.disk.keys(), ...this.vmOnly]) {
        if (p !== path && !p.startsWith(`${path}/`)) continue;
        this.vmOnly.delete(p);
        if (this.disk.delete(p)) changes.push({ path: p, content: null });
      }
      // The folder it was in may be empty now.
      const parent = path.lastIndexOf("/");
      if (parent > 0) await this.read(path.slice(0, parent), changes);
    }
  }
}
