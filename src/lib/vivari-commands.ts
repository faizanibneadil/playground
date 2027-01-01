/**
 * Terminal commands added to Vivari's own: name → CommonJS source
 * (BootOptions.commands). String.raw keeps their backslashes as written.
 */

/** `serve`: static files of the current folder with live reload. */
const SERVE = String.raw`
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const root = process.cwd();
const port = Number(process.env.PORT) || 3000;
const TYPES = {
  html: "text/html", htm: "text/html", css: "text/css",
  js: "text/javascript", mjs: "text/javascript",
  json: "application/json", map: "application/json", webmanifest: "application/manifest+json",
  txt: "text/plain", md: "text/plain", csv: "text/csv", xml: "application/xml",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf",
  mp3: "audio/mpeg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm",
  wasm: "application/wasm", pdf: "application/pdf",
};
const RELOAD =
  '<script>(()=>{const base=(location.pathname.match(/^\\/preview\\/\\d+/)||[""])[0];' +
  'new EventSource(base+"/__reload").onmessage=()=>location.reload()})()</script>';
const clients = new Set();

const escape = (s) => s.replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");

function type(file) {
  const t = TYPES[path.extname(file).slice(1).toLowerCase()] || "application/octet-stream";
  return /^text|json|xml|javascript/.test(t) ? t + "; charset=utf-8" : t;
}

function find(url) {
  const file = path.join(root, decodeURIComponent(url));
  if (file !== root && !file.startsWith(root + "/")) return null;
  for (const f of [file, path.join(file, "index.html"), file + ".html"]) {
    try {
      if (fs.statSync(f).isFile()) return f;
    } catch {}
  }
  return null;
}

function notFound(url) {
  const pages = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
  return (
    '<!DOCTYPE html><meta charset="utf-8"><title>Page not found</title>' +
    '<body style="font-family:system-ui,sans-serif;padding:2rem;color:#1f2937;background:#fff">' +
    "<h1>Page not found</h1><p>There is no file for <code>" + escape(url) + "</code> in this project.</p>" +
    (pages.length
      ? "<p>Pages you can open:</p><ul>" +
        pages.map((p) => '<li><a href="/' + encodeURIComponent(p) + '">' + escape(p) + "</a></li>").join("") + "</ul>"
      : "<p>Add an index.html file to get started.</p>")
  );
}

const server = http.createServer((req, res) => {
  const headers = { "Cache-Control": "no-store" };
  const url = req.url.split("?")[0];
  if (url === "/__reload") {
    res.writeHead(200, { ...headers, "Content-Type": "text/event-stream" });
    res.write(":\n\n");
    clients.add(res);
    res.on("close", () => clients.delete(res));
    return;
  }
  let file = null;
  try {
    file = find(url);
  } catch {}
  const mime = file ? type(file) : TYPES.html + "; charset=utf-8";
  let body = file ? fs.readFileSync(file) : notFound(url);
  if (mime.startsWith("text/html")) body = body + RELOAD;
  res.writeHead(file ? 200 : 404, { ...headers, "Content-Type": mime });
  res.end(body);
});

server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? "Port " + port + " is already in use." : e.message);
  process.exit(1);
});
server.listen(port, () => {
  console.log("Serving your files at http://localhost:" + port);
  console.log("The preview reloads when you edit a file. Press Ctrl+C to stop.");
});

let timer;
fs.watch(root, { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const c of clients) c.write("data: reload\n\n");
  }, 100);
});
`;

/** `sqlite file.sql`: runs every statement in a new in-memory database. */
const SQLITE = String.raw`
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");

// One entry per statement: { text, line }. A trigger's own semicolons do not end it.
function split(sql) {
  const out = [];
  let start = -1;
  let words = [];
  let afterSemicolon = false;
  const token = /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*'|"(?:[^"]|"")*"|\x60[^\x60]*\x60|\[[^\]]*\]|[A-Za-z_]\w*|\s+|[\s\S]/g;
  for (const m of sql.matchAll(token)) {
    const t = m[0];
    if (/^(\s|--|\/\*)/.test(t)) continue;
    if (t === ";") {
      const trigger = /^CREATE (TEMP |TEMPORARY )?TRIGGER\b/.test(words.join(" "));
      if (start >= 0 && !(trigger && words.at(-1) !== ";END")) {
        out.push({ text: sql.slice(start, m.index), line: sql.slice(0, start).split("\n").length });
        start = -1;
        words = [];
      }
      afterSemicolon = true;
      continue;
    }
    if (start < 0) start = m.index;
    const word = (afterSemicolon && words.length ? ";" : "") + t.toUpperCase();
    if (words.length < 3) words.push(word);
    else words[3] = word;
    afterSemicolon = false;
  }
  if (start >= 0) out.push({ text: sql.slice(start), line: sql.slice(0, start).split("\n").length });
  return out;
}

const show = (v) =>
  v === null ? "NULL" : v instanceof Uint8Array ? "x'" + Buffer.from(v).toString("hex") + "'" : String(v).replace(/\r?\n/g, "\\n");

function table(columns, rows) {
  const cells = rows.map((r) => r.map(show));
  const widths = columns.map((c, i) => cells.reduce((w, r) => Math.max(w, r[i].length), c.length));
  const rule = (l, m, r) => l + widths.map((w) => "─".repeat(w + 2)).join(m) + r;
  const row = (r, values) =>
    "│" + r.map((c, i) => {
      const n = values && (typeof values[i] === "number" || typeof values[i] === "bigint");
      return " " + (n ? c.padStart(widths[i]) : c.padEnd(widths[i])) + " ";
    }).join("│") + "│";
  return [
    rule("┌", "┬", "┐"), row(columns), rule("├", "┼", "┤"),
    ...cells.map((r, i) => row(r, rows[i])), rule("└", "┴", "┘"),
  ].join("\n");
}

const file = process.argv[2];
if (!file) {
  console.log("Usage: sqlite file.sql");
  process.exit(1);
}
let sql;
try {
  sql = fs.readFileSync(file, "utf8");
} catch {
  console.error("sqlite: cannot open " + file);
  process.exit(1);
}

const db = new DatabaseSync(":memory:");
let printed = false;
for (const { text, line } of split(sql)) {
  try {
    const stmt = db.prepare(text);
    const columns = stmt.columns().map((c) => c.name);
    if (columns.length) {
      stmt.setReturnArrays(true);
      stmt.setReadBigInts(true);
      const rows = stmt.all();
      console.log(table(columns, rows));
      console.log(rows.length + (rows.length === 1 ? " row" : " rows") + "\n");
    } else {
      const { changes } = stmt.run();
      if (!/^(INSERT|UPDATE|DELETE|REPLACE|WITH)\b/i.test(text)) continue;
      console.log(changes + (Number(changes) === 1 ? " row" : " rows") + " changed\n");
    }
    printed = true;
  } catch (e) {
    console.error("\x1b[31mError on line " + line + ": " + e.message + "\x1b[0m\n  in: " + text.split("\n")[0]);
    process.exit(1);
  }
}
if (!printed) console.log("Done. Add a SELECT to see some rows.");
`;

export const VM_COMMANDS: Record<string, string> = { serve: SERVE, sqlite: SQLITE };
