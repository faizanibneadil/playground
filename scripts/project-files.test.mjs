import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDiskChanges } from "../src/lib/project-files.ts";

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
