import assert from "node:assert/strict";
import { test } from "node:test";
import { isSynced, Project } from "../src/lib/vivari/project.ts";

/** An in-memory stand-in for the VM's file system. */
function fakeVm(initial) {
  const disk = new Map(Object.entries(initial));
  const dirs = new Set();
  const events = [];
  let wake = () => {};
  const emit = (path) => {
    events.push({ path });
    wake();
  };
  const fs = {
    mkdir: async (p) => {
      if (p === "/p") return;
      dirs.add(p);
      emit(p);
    },
    writeFile: async (p, c) => {
      disk.set(p, c);
      emit(p);
    },
    rm: async (p, { recursive = true } = {}) => {
      const inside = [...disk.keys()].filter((k) => k === p || k.startsWith(`${p}/`));
      if (!recursive && inside.length) throw new Error("ENOTEMPTY");
      for (const k of inside) disk.delete(k);
      for (const d of dirs) if (d === p || d.startsWith(`${p}/`)) dirs.delete(d);
      emit(p);
    },
    stat: async (p) => {
      const isDir = dirs.has(p) || [...disk.keys()].some((k) => k.startsWith(`${p}/`));
      if (!isDir && !disk.has(p)) throw new Error("ENOENT");
      return { size: disk.get(p)?.length ?? 0, isDirectory: () => isDir };
    },
    readdir: async (p) => [
      ...new Set(
        [...disk.keys()]
          .filter((k) => k.startsWith(`${p}/`))
          .map((k) => k.slice(p.length + 1).split("/")[0]),
      ),
    ],
    readFile: async (p) => new TextEncoder().encode(disk.get(p)),
    watch: () => {
      let open = true;
      return {
        close: () => {
          open = false;
          wake();
        },
        async *[Symbol.asyncIterator]() {
          while (open) {
            if (events.length) yield events.shift();
            else
              await new Promise((r) => {
                wake = r;
              });
          }
        },
      };
    },
  };
  const files = async (dir) => ({
    files: [...disk].map(([p, c]) => ({
      path: p.slice(dir.length + 1),
      contents: new TextEncoder().encode(c),
    })),
  });
  return { disk, dirs, vm: { fs, export: files } };
}

const settle = () => new Promise((r) => setTimeout(r, 450));

function make(initial, editorFiles) {
  const { disk, dirs, vm } = fakeVm(initial);
  const editor = new Map(Object.entries(editorFiles));
  const reports = [];
  const t = { disk, dirs, vm, editor, reports, resets: 0 };
  /** A new visit to the same project. */
  t.visit = () => {
    t.project = new Project(
      vm,
      "/p",
      () => [...editor].map(([path, content]) => ({ path, content })),
      (changes) => reports.push(...changes),
      () => t.resets,
    );
    return t.project.open();
  };
  /** What the editor does with the reports. */
  t.apply = () => {
    for (const { path, content } of reports.splice(0))
      if (content === null) editor.delete(path);
      else editor.set(path, content);
  };
  return t;
}

async function setup(initial, editorFiles) {
  const t = make(initial, editorFiles);
  await t.visit();
  return t;
}

test("opening writes the draft and takes over text that only the VM has", async () => {
  const t = await setup(
    {
      "/p/new.txt": "x",
      "/p/main.js": "0",
      "/p/package-lock.json": "{}",
      "/p/a.db": "\0",
    },
    { "main.js": "1", "b.js": "2" },
  );
  assert.deepEqual(Object.fromEntries(t.disk), {
    "/p/new.txt": "x",
    "/p/main.js": "1",
    "/p/package-lock.json": "{}",
    "/p/a.db": "\0",
    "/p/b.js": "2",
  });
  await settle();
  assert.deepEqual(t.reports, [{ path: "new.txt", content: "x" }]);
  t.project.close();
});

test("what the user removes while the project opens leaves the disk", async () => {
  const t = make({ "/p/a.js": "1", "/p/b.js": "2" }, { "a.js": "1", "b.js": "2" });
  const opened = t.visit();
  t.editor.delete("b.js");
  await opened;
  assert.deepEqual([...t.disk.keys()], ["/p/a.js"]);
  assert.deepEqual(t.reports, []);
  t.project.close();
});

test("a file that stops being text leaves the editor, never the VM", async () => {
  const big = "y".repeat(600 * 1024);
  const t = await setup({}, { "main.js": "1", "app.db": "", "log.csv": "small" });
  await settle();
  await t.vm.fs.writeFile("/p/app.db", "SQL\0");
  await t.vm.fs.writeFile("/p/log.csv", big);
  t.editor.set("log.csv", "typed");
  await settle();
  await t.project.push(); // Before the editor took the report.
  assert.deepEqual(t.reports, [
    { path: "app.db", content: null },
    { path: "log.csv", content: null },
  ]);
  t.project.close();
  t.reports.length = 0;
  // The old draft came back, as after a hard reload.
  await t.visit();
  assert.equal(t.reports.length, 2);
  t.apply();
  await t.project.push();
  assert.equal(t.disk.get("/p/app.db"), "SQL\0");
  assert.equal(t.disk.get("/p/log.csv"), big);
  t.project.close();
});

test("what a program writes right before leaving is there on return", async () => {
  const t = await setup({}, { "main.js": "1", "log.txt": "a", "typed.txt": "a" });
  await t.vm.fs.writeFile("/p/result.txt", "important");
  await t.vm.fs.writeFile("/p/log.txt", "ab");
  await t.vm.fs.writeFile("/p/typed.txt", "ab");
  t.project.close();
  t.editor.set("typed.txt", "newer, from another tab");
  await t.visit();
  t.apply();
  await t.project.push();
  assert.equal(t.disk.get("/p/result.txt"), "important");
  assert.equal(t.disk.get("/p/log.txt"), "ab");
  assert.equal(t.disk.get("/p/typed.txt"), "newer, from another tab");
  assert.equal(t.editor.get("result.txt"), "important");
  t.project.close();
});

test("Reset removes every extra file, also while the project opens", async () => {
  const extra = { "/p/a.js": "1", "/p/extra.txt": "x", "/p/app.db": "\0" };
  const t = await setup(extra, { "a.js": "1" });
  t.resets = 1;
  await t.project.push();
  assert.deepEqual([...t.disk.keys()], ["/p/a.js"]);
  t.project.close();

  const u = make(extra, { "a.js": "1" });
  const opened = u.visit();
  u.resets = 1;
  await opened;
  assert.deepEqual([...u.disk.keys()], ["/p/a.js"]);
  assert.deepEqual(u.reports, []);
  u.project.close();
});

test("the editor takes 1.5 MB from the VM, but keeps what it already shows", async () => {
  const text = "y".repeat(500 * 1024);
  const t = await setup({}, { "main.js": "1" });
  for (const n of [1, 2, 3, 4]) await t.vm.fs.writeFile(`/p/${n}.txt`, text);
  await settle();
  assert.deepEqual(
    t.reports.map((c) => c.path),
    ["1.txt", "2.txt", "3.txt"],
  );
  t.apply();
  await t.project.push();
  await t.vm.fs.writeFile("/p/main.js", "x".repeat(100 * 1024));
  await settle();
  assert.equal(t.reports.at(-1).content.length, 100 * 1024);
  assert.ok(t.disk.has("/p/4.txt"));
  t.project.close();
});

test("text the user pasted stays, whatever its size", async () => {
  const big = "y".repeat(600 * 1024);
  const t = await setup({}, { "a.txt": big });
  await settle();
  t.project.close();
  await t.visit();
  await settle();
  assert.deepEqual(t.reports, []);
  t.project.close();
});

test("closing while it opens writes nothing and leaves no watcher", async () => {
  const t = make({ "/p/a.js": "on the disk" }, { "a.js": "draft" });
  let watchers = 0;
  const { watch } = t.vm.fs;
  t.vm.fs.watch = () => {
    watchers++;
    return watch();
  };
  const opened = t.visit();
  t.project.close();
  await opened;
  assert.equal(watchers, 0);
  assert.equal(t.disk.get("/p/a.js"), "on the disk");
});

test("renames and deletes reach the disk, empty folders go too", async () => {
  const t = await setup({}, { "src/a.js": "1", "b.js": "2" });
  t.editor.delete("src/a.js");
  t.editor.set("lib/a.js", "1");
  await t.project.push();
  assert.deepEqual([...t.disk.keys()].sort(), ["/p/b.js", "/p/lib/a.js"]);
  t.project.close();
});

test("changes made in the VM are reported once, deleted folders file by file", async () => {
  const t = await setup({}, { "a.js": "1", "src/x.js": "x", "src/y.js": "y" });
  await settle();
  await t.vm.fs.writeFile("/p/new.txt", "hi");
  await t.vm.fs.writeFile("/p/node_modules/x/i.js", "skip");
  await t.vm.fs.rm("/p/src");
  await settle();
  assert.deepEqual(t.reports, [
    { path: "new.txt", content: "hi" },
    { path: "src/x.js", content: null },
    { path: "src/y.js", content: null },
  ]);
  t.project.close();
});

test("empty folders go both ways", async () => {
  const t = await setup({}, { "a.js": "1", "mine/": "" });
  assert.deepEqual([...t.dirs], ["/p/mine"]);
  await settle();
  await t.vm.fs.mkdir("/p/theirs");
  await settle();
  assert.deepEqual(t.reports, [{ path: "theirs/", content: "" }]);
  t.editor.delete("mine/");
  t.editor.set("theirs/", "");
  await t.project.push();
  assert.deepEqual([...t.dirs], ["/p/theirs"]);
  await t.vm.fs.rm("/p/theirs");
  await settle();
  assert.deepEqual(t.reports.at(-1), { path: "theirs/", content: null });
  t.project.close();
});

test("typing that is newer than a change in the VM wins", async () => {
  const t = await setup({}, { "a.js": "1" });
  await settle();
  await t.vm.fs.writeFile("/p/a.js", "from the VM");
  t.editor.set("a.js", "typed");
  await settle();
  assert.deepEqual(t.reports, []);
  assert.equal(t.disk.get("/p/a.js"), "typed");
  t.project.close();
});

test("a file that keeps changing in the VM is not overwritten by its older report", async () => {
  const t = await setup({}, { "log.txt": "0" });
  await settle();
  await t.vm.fs.writeFile("/p/log.txt", "1");
  await settle();
  t.editor.set("log.txt", "1"); // the report arrived, no push yet
  await t.vm.fs.writeFile("/p/log.txt", "2");
  await settle();
  assert.equal(t.disk.get("/p/log.txt"), "2");
  assert.deepEqual(t.reports.at(-1), { path: "log.txt", content: "2" });
  t.project.close();
});

test("isSynced", () => {
  assert.equal(isSynced("src/App.jsx"), true);
  assert.equal(isSynced("node_modules/a/b.js"), false);
  assert.equal(isSynced("package-lock.json"), false);
});
