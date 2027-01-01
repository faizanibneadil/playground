import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { VM_COMMANDS } from "../src/lib/vivari-commands.ts";

test("find, tree, rmdir, which and date", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "vm-commands-"));
  t.after(() => rmSync(cwd, { recursive: true }));
  for (const dir of ["src/lib", "empty", "node_modules/x"])
    mkdirSync(path.join(cwd, dir), { recursive: true });
  for (const file of ["src/a.js", "src/lib/b.js", "src/a.jsx", "node_modules/x/i.ts"])
    writeFileSync(path.join(cwd, file), "");
  const run = (name, ...args) => {
    const { stdout, stderr, status } = spawnSync(
      process.execPath,
      ["-e", VM_COMMANDS[name], "--", ...args],
      // As in the VM, where argv[1] is the command.
      { cwd, encoding: "utf8", env: { PATH: cwd } },
    );
    return [stdout.trim(), stderr.trim(), status];
  };
  // `node -e` has no argv[1], so the first argument takes its place.
  const vm = (name, ...args) => run(name, name, ...args);

  assert.equal(vm("find", "-name", "*.js")[0], "./src/a.js\n./src/lib/b.js");
  assert.equal(vm("find", "src", "-type", "d")[0], "src\nsrc/lib");
  assert.deepEqual(vm("find", "none"), ["", "find: none: No such file or directory", 1]);
  assert.equal(
    vm("tree")[0],
    ".\n├── empty\n├── node_modules\n└── src\n    ├── a.js\n    ├── a.jsx\n    └── lib\n        └── b.js",
  );
  assert.deepEqual(vm("rmdir", "src"), ["", "rmdir: src: Directory not empty", 1]);
  assert.deepEqual(vm("rmdir", "empty"), ["", "", 0]);
  assert.deepEqual(vm("which", "src", "none"), [path.join(cwd, "src"), "", 1]);
  assert.match(vm("date", "+%F %T")[0], /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
});
