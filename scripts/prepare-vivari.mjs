// Puts everything Vivari fetches at run time into public/, so the site serves it
// itself. Runs before `dev` and `build`; all outputs are git-ignored:
//   /sw.js, /assets/*        Vivari's service worker and (hashed) workers
//   /vendor/vivari/index.js  the SDK, imported by src/lib/vivari/engine.ts
//   /vendor/npm-pack.bin     the npm command
//   /vendor/pyodide/*        Python and pip
//   /vendor/sqlite/*         node:sqlite
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = path.join(root, "public");
const vendor = path.join(pub, "vendor");
const pkg = (name) => path.join(root, "node_modules", name);
const read = (...p) => readFileSync(path.join(...p), "utf8");

/** Replaces text that must be there: a new upstream version fails the build here. */
function patch(source, from, to) {
  if (!source.includes(from)) throw new Error(`prepare-vivari: not found: ${from}`);
  return source.replace(from, () => to);
}

for (const out of ["vendor", "assets", "sw.js"])
  rmSync(path.join(pub, out), { recursive: true, force: true });
mkdirSync(path.join(vendor, "pyodide"), { recursive: true });
mkdirSync(path.join(vendor, "sqlite"));
mkdirSync(path.join(vendor, "vivari"));

// --- Vivari ------------------------------------------------------------------
const vivari = path.join(pkg("@vivari/core"), "dist");
cpSync(path.join(vivari, "assets"), path.join(pub, "assets"), { recursive: true });
rmSync(path.join(pub, "assets", "sw.js"));
// Three upstream bugs. The file's name has no hash of these changes, which is why
// public/_headers does not cache it for good.
const worker = path.join(
  pub,
  "assets",
  readdirSync(path.join(pub, "assets")).find((f) => f.startsWith("process-worker-")),
);
const anchor = `\tconst notImplemented = (name) => () => {\n\t\tthrow new Error("child_process."`;
const promisify = `\tfor (const fn of [exec, execFile]) fn[Symbol.for("nodejs.util.promisify.custom")] = (...args) => {
\t\tlet child;
\t\tconst promise = new Promise((resolve, reject) => {
\t\t\tchild = fn(...args, (err, stdout, stderr) => err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr }));
\t\t});
\t\treturn Object.assign(promise, { child });
\t};
`;
// 1. util.promisify(execFile) gives a string, not { stdout, stderr }, and Next.js
// can't find its compiler.
const fixed = patch(read(worker), anchor, promisify + anchor);
// 2. Python's input() took every key for a whole line. It now reads like the >>> prompt:
// shows what is typed and waits for Enter.
const stdin = `\t\t\tstdin: () => {
\t\t\t\tconst chunk = read();
\t\t\t\treturn chunk == null || chunk === "" ? null : chunk;
\t\t\t},`;
const lines = `\t\t\tstdin: () => {
\t\t\t\tconst line = readLine();
\t\t\t\treturn line === null ? null : line + "\\n";
\t\t\t},`;
const quiet = `\tpyodide.runPython("import asyncio as _a; _a.get_event_loop()._system_exit_handler = lambda code: None; _a.get_event_loop()._keyboard_interrupt_handler = lambda: None; del _a");
`;
const reader = `\tconst readLine = makeLineReader(read, process.env.VV_TTY === "1" ? (text) => process.stderr.write(text) : null);
\ttry {
\t\tpyodide.setStdin({
`;
// 3. A Python error came with Pyodide's own frames above the user's and a JavaScript stack
// below the message. sys.exit() and Ctrl+C printed the same once more, from its event loop.
const message = "\tconst msg = e && e.message || String(e);\n\tconst last = msg";
const ownFrames = `\tconst msg = (e && e.message || String(e))
\t\t.replace(/\\n\\n    at [\\s\\S]*$/, "\\n")
\t\t.replace(/^  File "[^"]*\\/_pyodide\\/.*\\n(?:    .*\\n)*/gm, "");
\tconst last = msg`;
writeFileSync(
  worker,
  patch(
    patch(fixed, `\ttry {\n\t\tpyodide.setStdin({\n${stdin}`, quiet + reader + lines),
    message,
    ownFrames,
  ),
);
cpSync(path.join(vivari, "index.js"), path.join(vendor, "vivari", "index.js"));
// Previewed pages may show images from other sites. "require-corp" blocks most of
// them; "credentialless" doesn't, but Safari would refuse the whole page with it.
writeFileSync(
  path.join(pub, "sw.js"),
  patch(
    read(vivari, "assets", "sw.js"),
    'respHeaders.set("Cross-Origin-Embedder-Policy", "require-corp");',
    'respHeaders.set("Cross-Origin-Embedder-Policy", / Chrome\\//.test(navigator.userAgent) ? "credentialless" : "require-corp");',
  ),
);

// --- npm, in Vivari's archive format: u32le header length, header, all files ----
// The same fix Vivari's own pack carries (its scripts/vendor-npm.mjs): without it npm
// crashes on some peer dependencies.
const ARBORIST = "node_modules/@npmcli/arborist/lib/arborist/build-ideal-tree.js";
function fixPeerSet(source) {
  let s = patch(
    source,
    "  async #loadPeerSet (node, required) {\n",
    "  async #loadPeerSet (node, required) {\n    const peerSetParent = node.parent\n",
  );
  const edge = "      const parentEdge = node.parent.edgesOut.get(edge.name)\n";
  s = patch(
    s,
    edge,
    `      if (!node.parent) {\n        return peerSetParent.children.get(node.name) || node\n      }\n${edge}`,
  );
  const fail = "      this.#failPeerConflict(edge, parentEdge)\n    }\n    return node";
  return patch(
    s,
    `${fail}\n`,
    `${fail}.parent ? node : (peerSetParent.children.get(node.name) || node)\n`,
  );
}
const npm = pkg("npm");
const index = [];
const bodies = [];
let offset = 0;
for (const entry of readdirSync(npm, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => path.join(e.parentPath, e.name))
  .sort()) {
  const p = path.relative(npm, entry).split(path.sep).join("/");
  const body =
    p === ARBORIST ? Buffer.from(fixPeerSet(read(entry))) : readFileSync(entry);
  index.push({ p, o: offset, l: body.length });
  offset += body.length;
  bodies.push(body);
}
const { version } = JSON.parse(read(npm, "package.json"));
const header = Buffer.from(JSON.stringify({ version, files: index }));
const length = Buffer.alloc(4);
length.writeUInt32LE(header.length);
writeFileSync(
  path.join(vendor, "npm-pack.bin"),
  gzipSync(Buffer.concat([length, header, ...bodies]), { level: 9 }),
);

// --- Python --------------------------------------------------------------------
const pyodide = pkg("pyodide");
for (const f of [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
])
  cpSync(path.join(pyodide, f), path.join(vendor, "pyodide", f));

// pip needs micropip, which is not on npm. Pinned by hash, so it can't change.
const MICROPIP = {
  url: "https://files.pythonhosted.org/packages/17/54/d737f98fe5da2fd3375de34e9231c56550eefdd33ae9b671a25070792430/micropip-0.11.1-py3-none-any.whl",
  sha256: "768de165adb8e66906039d8fec4127a57f522dfdf8e6fbff877a4616941ecfd3",
};
const wheelName = path.basename(MICROPIP.url);
const cached = path.join(root, "node_modules", ".cache", "vivari", wheelName);
if (!existsSync(cached)) {
  const res = await fetch(MICROPIP.url);
  if (!res.ok) throw new Error(`prepare-vivari: ${res.status} for ${MICROPIP.url}`);
  mkdirSync(path.dirname(cached), { recursive: true });
  writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
}
const wheel = readFileSync(cached);
if (createHash("sha256").update(wheel).digest("hex") !== MICROPIP.sha256) {
  rmSync(cached);
  throw new Error(`prepare-vivari: wrong checksum for ${wheelName}`);
}
writeFileSync(path.join(vendor, "pyodide", wheelName), wheel);

// Every other package (numpy, pandas, …) comes from Pyodide's CDN when imported.
const lock = JSON.parse(read(pyodide, "pyodide-lock.json"));
const cdn = `https://cdn.jsdelivr.net/pyodide/v${JSON.parse(read(pyodide, "package.json")).version}/full/`;
for (const p of Object.values(lock.packages)) {
  if (p.name === "micropip") {
    p.file_name = wheelName;
    p.sha256 = MICROPIP.sha256;
  } else p.file_name = cdn + p.file_name;
}
writeFileSync(path.join(vendor, "pyodide", "pyodide-lock.json"), JSON.stringify(lock));

// --- SQLite --------------------------------------------------------------------
// The exact build Vivari was made for: bump it only together with @vivari/core.
cpSync(
  path.join(pkg("@sqlite.org/sqlite-wasm"), "dist", "sqlite3.wasm"),
  path.join(vendor, "sqlite", "sqlite3.wasm"),
);

// Cloudflare refuses static files over 25 MiB.
for (const dir of ["vendor", "assets"])
  for (const e of readdirSync(path.join(pub, dir), {
    recursive: true,
    withFileTypes: true,
  }))
    if (e.isFile() && statSync(path.join(e.parentPath, e.name)).size > 25 * 1024 * 1024)
      throw new Error(`prepare-vivari: ${e.name} is over 25 MiB`);
console.log("✓ Vivari prepared in public/");
