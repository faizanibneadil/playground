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

async function setup(initial, editorFiles) {
  const { disk, dirs, vm } = fakeVm(initial);
  const editor = new Map(Object.entries(editorFiles));
  const reports = [];
  const project = new Project(
    vm,
    "/p",
    () => [...editor].map(([path, content]) => ({ path, content })),
    (changes) => reports.push(...changes),
  );
  await project.open();
  return { disk, dirs, vm, editor, reports, project };
}

test("opening writes the editor's files and removes stale ones, not tool output", async () => {
  const t = await setup(
    { "/p/old.js": "x", "/p/package-lock.json": "{}", "/p/data.db": "a\0b" },
    { "main.js": "1" },
  );
  assert.deepEqual([...t.disk.keys()].sort(), [
    "/p/data.db",
    "/p/main.js",
    "/p/package-lock.json",
  ]);
  await settle();
  assert.deepEqual(t.reports, [], "our own writes are not reported");
  t.project.close();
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
