import assert from "node:assert/strict";
import { test } from "node:test";
import { diffLines, parseReply, sameText } from "../src/lib/assistant.ts";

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
