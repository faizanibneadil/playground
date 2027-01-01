import assert from "node:assert/strict";
import { test } from "node:test";
import { createTypedLine, uncaughtText } from "./vivari-tty.mjs";

/** What the screen shows after `output`, for one line. */
function screen(output) {
  const cells = [];
  let at = 0;
  for (const c of output) {
    if (c === "\b") at--;
    else cells[at++] = c;
  }
  return cells.join("").trimEnd();
}
function typing() {
  let shown = "";
  const feed = createTypedLine((t) => {
    shown += t;
  });
  return { feed, shown: () => screen(shown) };
}

test("keys become one line on Enter, shown as they are typed", () => {
  const t = typing();
  assert.deepEqual(t.feed("h"), []);
  assert.deepEqual(t.feed("ex\x7fy"), []);
  assert.equal(t.shown(), "hey");
  assert.deepEqual(t.feed("\r"), ["hey\n"]);
  assert.deepEqual(t.feed("a\r\nb\nc"), ["a\n", "b\n"], "a paste of several lines");
});

test("arrow keys edit the line and never end up in it", () => {
  const t = typing();
  t.feed("held\x1b[D\x1b[D\x1b[Dl\x1b[C\x1b[H\x1b[3~H\x1b[F!");
  assert.equal(t.shown(), "Hleld!");
  assert.deepEqual(t.feed("\x1b[5~\x1b[1;5C\n"), ["Hleld!\n"]);
});

test("up and down bring back earlier lines", () => {
  const t = typing();
  t.feed("one\ntwo\n");
  assert.deepEqual(t.feed("x\x1b[A\x1b[A\x1b[A\n"), ["one\n"]);
  assert.deepEqual(t.feed("\x1b[A\x1b[B\n"), ["\n"]);
});

test("Ctrl+D ends the input, or hands over what is typed", () => {
  const t = typing();
  assert.deepEqual(t.feed("\x04"), [null]);
  assert.deepEqual(t.feed("ab\x04"), ["ab"]);
});

const STACK = `TypeError: bad thing
    at boom (file:///home/javascript/main.js:3:9)
    at Object.eval (file:///home/javascript/main.js:1:84)
    at compile (http://app.localhost:4411/assets/1a2b/process-worker-Csg4Z1WR.js:99124:24)
    at Module.callPyObject (http://app.localhost:4411/vendor/pyodide/pyodide.asm.mjs:1:624774)
    at eval (<anonymous>)
    at Object.eval (file:///bin/node.js:342:10)`;

test("an uncaught error shows the user's line, without our frames", () => {
  const source = 'console.log("one");\nfunction boom() {\n  throw new TypeError();\n}';
  assert.equal(
    uncaughtText(STACK, () => source),
    `/home/javascript/main.js:3
  throw new TypeError();
        ^

TypeError: bad thing
    at boom (file:///home/javascript/main.js:3:9)
    at file:///home/javascript/main.js:1`,
  );
  assert.equal(
    uncaughtText("Error: x", () => source),
    "Error: x",
  );
});
