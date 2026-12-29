import assert from "node:assert/strict";
import { test } from "node:test";
import { askAssistant, diffLines, parseReply, sameText } from "../src/lib/assistant.ts";

const original = "for i in range(3)\n    print(i)\n";
const fixed = "for i in range(3):\n    print(i)\n";

test("takes the file out of the tags, with or without a fence", () => {
  for (const body of [fixed, `\`\`\`python\n${fixed}\`\`\`\n`]) {
    const reply = parseReply(
      `Added a colon.\n<updated_file>\n${body}</updated_file>`,
      original,
    );
    assert.deepEqual(reply, { text: "Added a colon.", updated: fixed });
  }
});

test("keeps the first line's indentation and fences inside a file", () => {
  const md = "  # Title\n```js\nlet a;\n```\nend\n";
  assert.equal(parseReply(`<updated_file>\n${md}</updated_file>`, "x\n").updated, md);
});

test("a plain answer, or an unchanged file, changes nothing", () => {
  assert.equal(parseReply("It prints 0 to 2.", original).updated, null);
  assert.equal(
    parseReply(`<updated_file>\n${original}</updated_file>`, original).updated,
    null,
  );
});

test("never offers an incomplete or empty file", () => {
  assert.throws(() => parseReply("<updated_file>\nfor i", original), /too long/);
  assert.throws(
    () => parseReply(`<updated_file>\n${fixed}</updated_file>`, original, true),
    /too long/,
  );
  assert.throws(() => parseReply("<updated_file>\n</updated_file>", original), /empty/);
});

test("diffs by line", () => {
  assert.deepEqual(diffLines(original, fixed), [
    { type: "removed", text: "for i in range(3)" },
    { type: "added", text: "for i in range(3):" },
    { type: "same", text: "    print(i)" },
  ]);
  assert.ok(sameText("a\r\nb", "a\nb"));
});

/** Answers each request with the next status; failures ask for a 1s wait. */
function mockService(t, statuses) {
  t.mock.method(globalThis, "fetch", async () => {
    const status = statuses.shift();
    return status === 200
      ? Response.json({ choices: [{ message: { content: "Done." } }] })
      : new Response("{}", { status, headers: { "Retry-After": "1" } });
  });
}
const file = { path: "main.py", content: original };

test("tries again when the service fails or is busy", async (t) => {
  mockService(t, [503, 402, 200]);
  const waits = [];
  const reply = await askAssistant("fix", file, (s) => waits.push(s));
  assert.equal(reply.text, "Done.");
  assert.deepEqual(waits, [1, 1]);
});

test("stops after three failures, or when still limited after a wait", async (t) => {
  mockService(t, [503, 400, 503, 200]);
  await assert.rejects(
    askAssistant("fix", file, () => {}),
    /error 503/,
  );
  mockService(t, [402, 402, 200]);
  await assert.rejects(
    askAssistant("fix", file, () => {}),
    /still busy/,
  );
});
