// Copies the in-browser language runtimes into public/runtimes so the site
// serves them itself (no third-party CDN at run time):
//   - Pyodide (Python → WASM)
//   - sql.js (SQLite → WASM)
//   - a single ESM bundle of react + react-dom/client + react/jsx-runtime
// Runs automatically before `dev` and `build` (see package.json).
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const out = path.join(root, "public", "runtimes");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// --- Pyodide -----------------------------------------------------------------
const pyodideDir = path.dirname(require.resolve("pyodide/package.json"));
mkdirSync(path.join(out, "pyodide"));
for (const f of [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
]) {
  cpSync(path.join(pyodideDir, f), path.join(out, "pyodide", f));
}

// --- sql.js ------------------------------------------------------------------
const sqlDir = path.join(root, "node_modules", "sql.js", "dist");
mkdirSync(path.join(out, "sqljs"));
cpSync(path.join(sqlDir, "sql-wasm.wasm"), path.join(out, "sqljs", "sql-wasm.wasm"));
// Loader for the SQL Web Worker (public/workers/sql.js uses importScripts).
cpSync(path.join(sqlDir, "sql-wasm.js"), path.join(out, "sqljs", "sql-wasm.js"));

// --- React vendor bundle -----------------------------------------------------
// One ESM file exporting three namespaces; the React runtime builds tiny shim
// modules for "react", "react-dom/client" and "react/jsx-runtime" on top of
// it, using the export-name lists written to react-exports.json.
const specifiers = {
  react: "react",
  "react-dom": "react-dom",
  "react-dom/client": "react-dom/client",
  "react/jsx-runtime": "react/jsx-runtime",
};
const names = {};
for (const [spec, mod] of Object.entries(specifiers)) {
  names[spec] = Object.keys(require(mod)).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k));
}
const entry = path.join(out, "react-entry.js");
writeFileSync(
  entry,
  `import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as JSXRuntime from "react/jsx-runtime";
export const modules = {
  "react": React,
  "react-dom": ReactDOM,
  "react-dom/client": ReactDOMClient,
  "react/jsx-runtime": JSXRuntime,
};
`,
);
await build({
  entryPoints: [entry],
  bundle: true,
  format: "esm",
  minify: true,
  outfile: path.join(out, "react", "react-all.js"),
  define: { "process.env.NODE_ENV": '"production"' },
  absWorkingDir: root,
  logLevel: "warning",
});
rmSync(entry);
writeFileSync(path.join(out, "react", "react-exports.json"), JSON.stringify(names));

if (!existsSync(path.join(out, "react", "react-all.js"))) {
  throw new Error("React vendor bundle was not produced");
}
console.log("✓ runtimes prepared in public/runtimes");
