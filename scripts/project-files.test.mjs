import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDiskChanges, applyDiskFolders } from "../src/lib/project-files.ts";

const files = [
  { path: "main.py", content: "print(1)" },
  { path: "empty.txt", content: "" },
];

test("takes over files added, changed and deleted inside the VM", () => {
  assert.deepEqual(
    applyDiskChanges(files, [
      { path: "main.py", content: "print(2)" },
      { path: "empty.txt", content: null },
      { path: "out/log.txt", content: "" },
    ]),
    [
      { path: "main.py", content: "print(2)" },
      { path: "out/log.txt", content: "" },
    ],
  );
});

test("changes nothing when the project already has the same contents", () => {
  const same = [
    { path: "main.py", content: "print(1)" },
    { path: "empty.txt", content: "" },
    { path: "gone.txt", content: null },
  ];
  assert.equal(applyDiskChanges(files, same), files);
});

test("empty folders made and removed inside the VM", () => {
  const folders = ["a", "b"];
  const change = (path, content) => [{ path, content }];
  assert.deepEqual(applyDiskFolders(folders, change("c/", "")), ["a", "b", "c"]);
  assert.deepEqual(applyDiskFolders(folders, change("a/", null)), ["b"]);
  assert.equal(applyDiskFolders(folders, change("a/", "")), folders);
  assert.equal(applyDiskChanges(files, change("c/", "")), files);
});
