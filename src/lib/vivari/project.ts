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
const PULL_MS = 300;

/** Whether a changed file in the VM belongs in the editor, by its name. */
export function isSynced(path: string): boolean {
  const parts = path.split("/");
  return (
    !SKIP_FILES.test(parts[parts.length - 1]) && !parts.some((p) => SKIP_DIRS.has(p))
  );
}

/** The text of a file, or null when it isn't one the editor can show. */
function textOf(bytes: Uint8Array): string | null {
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

/** Keeps a project's directory in the VM and the editor's files the same, in both
 * directions. All disk access goes through one queue, so a read never sees half of
 * our own writes. */
export class Project {
  /** What is in the VM, as far as the editor is concerned. */
  private disk = new Map<string, string>();
  /** The editor's files when they were last pushed. */
  private seen = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();
  private pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watcher: { close(): void } | null = null;

  private readonly vm: Pick<Vivari, "fs" | "export">;
  readonly dir: string;
  private readonly files: () => ProjectFile[];
  private readonly report: (changes: DiskChange[]) => void;

  constructor(
    vm: Pick<Vivari, "fs" | "export">,
    dir: string,
    files: () => ProjectFile[],
    report: (changes: DiskChange[]) => void,
  ) {
    this.vm = vm;
    this.dir = dir;
    this.files = files;
    this.report = report;
  }

  /** Makes the directory hold exactly the editor's files (plus what tools made). */
  async open() {
    await this.vm.fs.mkdir(this.dir);
    const found = await this.vm.export(this.dir, { exclude: [...SKIP_DIRS] });
    for (const { path, contents } of found.files) {
      const text = isSynced(path) ? textOf(contents) : null;
      if (text !== null) this.disk.set(path, text);
    }
    // As if the editor had held them all: the push removes the ones it doesn't.
    this.seen = new Map(this.disk);
    void this.watch();
    await this.push();
  }

  close() {
    clearTimeout(this.timer);
    this.watcher?.close();
  }

  /** Writes the editor's changes since the last push. */
  push(): Promise<void> {
    return this.enqueue(async () => {
      const files = new Map(this.files().map((f) => [f.path, f.content]));
      for (const path of this.seen.keys())
        if (!files.has(path) && this.disk.delete(path))
          await this.remove(path, [...files.keys()]);
      for (const [path, content] of files) {
        if (this.seen.get(path) === content || this.disk.get(path) === content) continue;
        if (isFolder(path)) await this.vm.fs.mkdir(`${this.dir}/${path.slice(0, -1)}`);
        else await this.vm.fs.writeFile(`${this.dir}/${path}`, content);
        this.disk.set(path, content);
      }
      this.seen = files;
    });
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
        editor.get(path) !== this.seen.get(path) && editor.get(path) !== before.get(path);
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
      const text = stat.size > MAX_BYTES ? null : textOf(await fs.readFile(abs));
      if (text === null || text === this.disk.get(path)) return;
      this.disk.set(path, text);
      changes.push({ path, content: text });
    } catch {
      // Gone: a file, or a folder with everything in it.
      for (const p of [...this.disk.keys()]) {
        if (p !== path && !p.startsWith(`${path}/`)) continue;
        this.disk.delete(p);
        changes.push({ path: p, content: null });
      }
      // The folder it was in may be empty now.
      const parent = path.lastIndexOf("/");
      if (parent > 0) await this.read(path.slice(0, parent), changes);
    }
  }
}
