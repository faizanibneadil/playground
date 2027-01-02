import assert from "node:assert/strict";
import { test } from "node:test";
import { guardLoops, guardResponse } from "./loop-guard.mjs";

/** Runs the code with a check that gives up after 1000 rounds. */
function run(code) {
  let rounds = 0;
  globalThis.__vvLoop = () => {
    if (++rounds > 1000) throw new Error("endless");
  };
  try {
    return new Function(guardLoops(code, "script"))();
  } finally {
    delete globalThis.__vvLoop;
  }
}

test("endless loops of every form stop", () => {
  for (const code of [
    "while (true) {}",
    "for (;;);",
    "do {} while (true)",
    "while (1) while (1) ;",
    "let i = 0;\nwhile (i < 5) {\n}",
    "if (1) for (;;) if (1) ; else ;",
  ])
    assert.throws(() => run(code), /endless/, code);
});

test("other code does the same as before", () => {
  const code = `var out = [];
for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) out.push(i + "" + j);
outer: while (true) { do out.push("x"); while (out.length < 6); break outer; }
if (i) while (i--) ; else out = 0;
for (const k of "ab") out.push(k);`;
  globalThis.__vvLoop = () => {};
  const value = (s) => new Function(`${s}\nreturn out.join()`)();
  assert.equal(value(guardLoops(code, "script")), value(code));
  delete globalThis.__vvLoop;
  assert.equal(guardLoops(code, "script").split("\n").length, code.split("\n").length);
});

test("only the user's own scripts change", () => {
  const loop = "while (x) {}";
  assert.equal(guardResponse(loop, "text/javascript", "/node_modules/a.js"), loop);
  assert.equal(guardResponse("while (", "text/javascript", "/a.js"), "while (");
  assert.notEqual(guardResponse(loop, "text/javascript", "/a.js"), loop);
  assert.notEqual(
    guardResponse(`with (a) { ${loop} }`, "text/javascript", "/a.js"),
    `with (a) { ${loop} }`,
  );
  const json = `<script type="application/json">"${loop}"</script>`;
  assert.equal(guardResponse(json, "text/html", "/"), json);
  assert.match(
    guardResponse(`<p>${loop}</p><script>${loop}</script>`, "text/html", "/"),
    /^<p>while \(x\) {}<\/p><script>while \(x\) {globalThis/,
  );
});
