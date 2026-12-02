/**
 * Loop protection for preview scripts. A sandboxed preview often shares the
 * page's process (always on Android, Firefox and Safari), so `while (true) {}`
 * there would freeze the whole playground. Every loop body gets a check at
 * its start; a loop that keeps the page busy for over 2.5 seconds is
 * stopped with a clear error (see __playgroundLoop in console-bridge).
 *
 * Uses sucrase's tokenizer (already loaded for JSX/TypeScript), so strings,
 * comments, regexes and template literals are never touched, and nothing is
 * inserted on a new line — line numbers in errors stay the same.
 */
import { parse } from "sucrase/dist/esm/parser";
import { TokenType as tt } from "sucrase/dist/esm/parser/tokenizer/types";

/** Name of the guard function the preview defines. */
export const LOOP_GUARD_NAME = "__playgroundLoop";

interface Token {
  type: number;
  start: number;
  end: number;
}

const OPENERS = new Set<number>([tt.braceL, tt.dollarBraceL, tt.braceBarL]);
const CLOSERS = new Set<number>([tt.braceR, tt.braceBarR]);

function matching(tokens: Token[], from: number, open: Set<number>, close: Set<number>) {
  let depth = 0;
  for (let i = from; i < tokens.length; i++) {
    if (open.has(tokens[i].type)) depth++;
    else if (close.has(tokens[i].type) && --depth === 0) return i;
  }
  return -1;
}

const COMPOUND = new Set<number>([
  tt._if,
  tt._for,
  tt._while,
  tt._do,
  tt._switch,
  tt._try,
  tt._function,
  tt._class,
]);

/** Index of the `;` ending the statement that starts at `from`, or -1. */
function statementEnd(tokens: Token[], from: number): number {
  let depth = 0;
  for (let i = from; i < tokens.length; i++) {
    const type = tokens[i].type;
    if (type === tt.parenL || type === tt.bracketL || OPENERS.has(type)) depth++;
    else if (type === tt.parenR || type === tt.bracketR || CLOSERS.has(type)) {
      if (--depth < 0) return -1;
    } else if (type === tt.semi && depth === 0) return i;
  }
  return -1;
}

/** Returns `code` with a guard at the start of every loop body; the code
 * unchanged if it can't be parsed (its syntax error is reported elsewhere). */
export function protectLoops(
  code: string,
  file: string,
  options: { jsx?: boolean; typescript?: boolean } = {},
): string {
  if (!/\b(?:for|while|do)\b/.test(code)) return code;
  let tokens: Token[];
  try {
    tokens = parse(code, Boolean(options.jsx), Boolean(options.typescript), false)
      .tokens as unknown as Token[];
  } catch {
    return code;
  }

  const lineAt = (pos: number) => code.slice(0, pos).split("\n").length;
  const guard = (pos: number) =>
    `if (${LOOP_GUARD_NAME}(${JSON.stringify(`${file}:${lineAt(pos)}`)})) break;`;
  /** [position, text to insert, characters to replace] */
  const edits: [number, string, number][] = [];
  /** Indexes of the `while` that ends a do…while (not a loop of its own). */
  const doWhileTails = new Set<number>();

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === tt._do) {
      const body = tokens[i + 1];
      if (body?.type !== tt.braceL) continue;
      edits.push([body.end, guard(t.start), 0]);
      const close = matching(tokens, i + 1, OPENERS, CLOSERS);
      if (close !== -1 && tokens[close + 1]?.type === tt._while)
        doWhileTails.add(close + 1);
    } else if ((t.type === tt._for || t.type === tt._while) && !doWhileTails.has(i)) {
      let open = i + 1;
      // for await (…)
      if (tokens[open] && tokens[open].type !== tt.parenL) open++;
      if (tokens[open]?.type !== tt.parenL) continue;
      const close = matching(tokens, open, new Set([tt.parenL]), new Set([tt.parenR]));
      const body = tokens[close + 1];
      if (close === -1 || !body) continue;
      if (body.type === tt.braceL) edits.push([body.end, guard(t.start), 0]);
      else if (body.type === tt.semi) edits.push([body.start, `{${guard(t.start)}}`, 1]);
      else {
        // A one-line statement body, e.g. `while (n > 0) n++;`: wrap it in
        // braces with the guard. Statements that hold other statements, or
        // span lines, are left alone.
        if (COMPOUND.has(body.type)) continue;
        const end = statementEnd(tokens, close + 1);
        if (end === -1 || code.slice(body.start, tokens[end].end).includes("\n"))
          continue;
        edits.push([body.start, `{${guard(t.start)} `, 0]);
        edits.push([tokens[end].end, "}", 0]);
      }
    }
  }

  let out = code;
  for (const [pos, text, remove] of edits.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, pos) + text + out.slice(pos + remove);
  }
  return out;
}
