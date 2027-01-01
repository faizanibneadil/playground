// The console we add to Vivari prints what Node's own does.
import assert from "node:assert/strict";
import { Console } from "node:console";
import { Writable } from "node:stream";
import { test } from "node:test";
import util from "node:util";
import { withNodeMethods } from "./vivari-console.mjs";

function output(make, run) {
  let text = "";
  const write = (s) => {
    text += s;
  };
  run(make(write));
  return text;
}
const ours = (write) => {
  const print = (...args) => write(`${util.format(...args)}\n`);
  return withNodeMethods({ log: print, error: print, trace: print }, util);
};
const node = (write) => {
  const stdout = new Writable({
    write(chunk, _, done) {
      write(String(chunk));
      done();
    },
  });
  return new Console({ stdout, stderr: stdout });
};

const cases = {
  "table of objects": (c) =>
    c.table([
      { a: 1, b: "x" },
      { a: 2, c: [1, 2, 3, 4] },
    ]),
  "table of values": (c) => c.table([1, "two", { a: null }]),
  "table of an object, chosen columns": (c) => c.table({ x: { a: 1, b: 2 } }, ["b"]),
  "table of a Set": (c) => c.table(new Set(["a", 2])),
  "table of a Map": (c) => c.table(new Map([["k", { a: 1 }]])),
  "table of a plain value": (c) => c.table("hi %s"),
  "nested groups": (c) => {
    c.group("One %s", "x");
    c.log("a\nb", { k: 1 });
    c.groupCollapsed();
    c.warn("100%");
    c.groupEnd();
    c.table([[1, 2]]);
    c.groupEnd();
    c.groupEnd();
    c.log("%d done", 3);
  },
  counts: (c) => {
    c.count();
    c.count();
    c.count("x");
    c.countReset();
    c.count();
  },
  assert: (c) => {
    c.assert(true, "no");
    c.assert(false);
    c.assert(false, { a: 1 });
    c.assert(false, "is %d", 4);
  },
};
for (const [name, run] of Object.entries(cases))
  test(name, () => assert.equal(output(ours, run), output(node, run)));

test("time", () => {
  const text = output(ours, (c) => {
    c.time("t");
    c.timeLog("t", "so far");
    c.timeEnd("t");
  });
  assert.match(text, /^t: [\d.]+ms so far\nt: [\d.]+ms\n$/);
});
