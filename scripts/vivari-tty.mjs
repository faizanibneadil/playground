// Parts of a terminal and of Node that Vivari leaves out. prepare-vivari.mjs writes
// these functions into Vivari's worker as text, so they use nothing from outside.

/**
 * What a terminal does for a program that reads lines: it shows what is typed, edits
 * it, and hands it over on Enter. Returns a function that takes what was typed and
 * gives the finished lines; null among them is the end of the input (Ctrl+D).
 */
export function createTypedLine(echo) {
  const history = [];
  let line = [];
  let at = 0;
  let shown = history.length;
  /** Draws `next` over the line, with the cursor at `cursor`. */
  const draw = (next, cursor) => {
    const blank = " ".repeat(Math.max(0, line.length - next.length));
    const end = next.length + blank.length;
    echo("\b".repeat(at) + next.join("") + blank + "\b".repeat(end - cursor));
    line = next;
    at = cursor;
  };
  const recall = (i) => {
    if (i < 0 || i > history.length) return;
    shown = i;
    const next = [...(history[i] ?? "")];
    draw(next, next.length);
  };
  const erase = (from) => {
    if (from >= 0 && from < line.length) draw(line.toSpliced(from, 1), from);
  };
  const keys = {
    A: () => recall(shown - 1),
    B: () => recall(shown + 1),
    C: () => at < line.length && draw(line, at + 1),
    D: () => at > 0 && draw(line, at - 1),
    H: () => draw(line, 0),
    F: () => draw(line, line.length),
    "1~": () => draw(line, 0),
    "4~": () => draw(line, line.length),
    "3~": () => erase(at),
  };
  const take = () => {
    const text = line.join("");
    line = [];
    at = 0;
    return text;
  };

  const feed = (typed) => {
    const done = [];
    // An escape sequence, an Enter, or one character.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the terminal sends them.
    const parts = /\x1b(?:\[[\d;]*[A-Za-z~]|O.|.)?|\r\n?|[\s\S]/gu;
    for (const key of typed.match(parts) ?? []) {
      if (key[0] === "\x1b") keys[key.slice(2)]?.();
      else if (key === "\n" || key[0] === "\r") {
        const text = take();
        if (text.trim() && text !== history.at(-1)) history.push(text);
        shown = history.length;
        echo("\n");
        done.push(`${text}\n`);
      } else if (key === "\x7f" || key === "\b") erase(at - 1);
      else if (key === "\x04") done.push(line.length ? take() : null);
      else if (key === "\t" || key >= " ") {
        if (at < line.length) draw(line.toSpliced(at, 0, key), at + 1);
        else {
          line.push(key);
          at++;
          echo(key);
        }
      }
    }
    return done;
  };
  /** Forgets the half-typed line (Ctrl+C). */
  feed.reset = take;
  return feed;
}

/** An error's stack with the user's own lines only, as Node would name them. */
export function userStack(stack) {
  return String(stack)
    .split("\n")
    .filter(
      (l) =>
        !/^\s+at .*(\/assets\/.*process-worker-|\/vendor\/pyodide\/|file:\/\/\/bin\/\w+\.js:)/.test(
          l,
        ) && l.trim() !== "at eval (<anonymous>)",
    )
    .map((l) =>
      l
        .replace(/^(\s+at (?:async )?)(?:Object\.)?eval \((file:\/\/[^()]+)\)$/, "$1$2")
        // Vivari puts code of its own in front of the first line.
        .replace(/^(\s+at .*file:\/\/[^()]+:1):\d+(\)?)$/, "$1$2"),
    )
    .join("\n");
}

/** "file:line", that line and a mark under the column, as Node starts an error. */
export function sourceLine(file, line, column, read) {
  let source = "";
  try {
    source = read(file).split("\n")[line - 1] ?? "";
  } catch {}
  if (!source.trim() || source.length > 300) return `${file}:${line}\n\n`;
  // In TypeScript the columns are those of the code without its types.
  const mark = column && column <= source.length && !/\.[cm]?tsx?$/.test(file);
  const caret = mark ? `\n${source.slice(0, column - 1).replace(/[^\t]/g, " ")}^` : "";
  return `${file}:${line}\n${source}${caret}\n\n`;
}

/** An uncaught error's text, with the line of the user's code it came from. */
export function uncaughtText(text, read) {
  const stack = userStack(text);
  const at = stack.match(/\n\s+at .*?file:\/\/(\/[^()]+?):(\d+)(?::(\d+))?\)?(?:\n|$)/);
  if (!at || at[1].includes("/node_modules/")) return stack;
  return sourceLine(at[1], Number(at[2]), Number(at[3]), read) + stack;
}
