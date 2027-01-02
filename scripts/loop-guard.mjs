/** Stops endless loops in previewed pages. They run in the playground's own thread, so
 * one would freeze the editor too, and the page reloads while a loop is half typed.
 * prepare-vivari.mjs bundles this into the service worker. */
import { parse } from "acorn";

/** Libraries are big and have no half-typed loops. */
const LIBRARY = /\/node_modules\/|^\/(@|_next\/|_nuxt\/)|\.min\.m?js/;
const LOOPS = new Set(["WhileStatement", "DoWhileStatement", "ForStatement"]);
/** Defined in public/vv-devtools/chobitsu.js. */
const CHECK = "globalThis.__vvLoop?.();";

/** The script with a check in every loop, on the same lines. What does not parse comes
 * back as it is: the browser reports it. */
export function guardLoops(source, sourceType = "module") {
  if (!/\b(while|for)\b/.test(source)) return source;
  let tree;
  try {
    tree = parse(source, { ecmaVersion: "latest", sourceType, allowHashBang: true });
  } catch {
    return source;
  }
  const inserts = [];
  const visit = (node) => {
    if (LOOPS.has(node.type)) {
      const { body } = node;
      if (body.type === "BlockStatement") inserts.push([body.start + 1, CHECK]);
      else inserts.push([body.start, `{${CHECK}`], [body.end, "}"]);
    }
    for (const child of Object.values(node))
      for (const n of Array.isArray(child) ? child : [child])
        if (typeof n?.type === "string") visit(n);
  };
  visit(tree);
  // From the end, so that positions stay right; of two at one place the inner one,
  // found last, is an end that has to come first.
  return inserts
    .map((insert, i) => [...insert, i])
    .sort((a, b) => b[0] - a[0] || a[2] - b[2])
    .reduce((s, [at, text]) => s.slice(0, at) + text + s.slice(at), source);
}

/** A page's own scripts, or a script file. */
export function guardResponse(body, type, path) {
  if (LIBRARY.test(path)) return body;
  if (/javascript/.test(type)) {
    const guarded = guardLoops(body);
    return guarded === body ? guardLoops(body, "script") : guarded;
  }
  if (!type.includes("text/html")) return body;
  return body.replace(
    /(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi,
    (all, open, attributes, code, close) => {
      const kind = attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1];
      if (kind && kind !== "module" && !/javascript/.test(kind)) return all;
      return open + guardLoops(code, kind === "module" ? "module" : "script") + close;
    },
  );
}
