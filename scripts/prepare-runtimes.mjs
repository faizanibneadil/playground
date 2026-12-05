// Copies the in-browser language runtimes into public/runtimes so the site
// serves them itself (no third-party CDN at run time):
//   - Pyodide (Python → WASM)
//   - sql.js (SQLite → WASM)
//   - a single ESM bundle of react + react-dom/client + react/jsx-runtime
//   - the Wasmer JavaScript SDK (@wasmer/sdk, browser build) for /templates
//   - Monaco's AMD build for /templates (cross-origin isolated pages can't
//     count on a CDN sending Cross-Origin-Resource-Policy headers)
// Runs automatically before `dev` and `build` (see package.json).
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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

// --- Wasmer SDK --------------------------------------------------------------
// Served as-is (dist/ + pkg/ keep their relative imports and the worker URL
// the SDK derives from import.meta.url) and loaded with a native import() by
// src/lib/wasmer. Its one bare import, the WISP client (only used for
// optional outbound networking), is bundled next to it and re-pointed.
// (package.json isn't exported; the browser entry is <root>/dist/index.js.)
const wasmerDir = path.resolve(
  path.dirname(require.resolve("@wasmer/sdk/browser")),
  "..",
);
const wasmerOut = path.join(out, "wasmer");
const skip = (src) => /\.(d\.ts|map)$/.test(src);
cpSync(path.join(wasmerDir, "dist"), path.join(wasmerOut, "dist"), {
  recursive: true,
  filter: (src) => !skip(src),
});
cpSync(path.join(wasmerDir, "pkg"), path.join(wasmerOut, "pkg"), {
  recursive: true,
  filter: (src) => !skip(src),
});
await build({
  // Resolved from the SDK's own dist/ so esbuild picks the package's ESM build.
  stdin: {
    contents: `export * from "@mercuryworkshop/wisp-js/client";`,
    resolveDir: path.join(wasmerDir, "dist"),
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  minify: true,
  outfile: path.join(wasmerOut, "wisp-client.js"),
  logLevel: "warning",
});
const wispNetwork = path.join(wasmerOut, "dist", "wisp-network.js");
const wispSource = readFileSync(wispNetwork, "utf8");
const BARE_WISP = `"@mercuryworkshop/wisp-js/client"`;
if (!wispSource.includes(BARE_WISP)) {
  throw new Error("@wasmer/sdk: WISP client import not found — update prepare-runtimes");
}
writeFileSync(wispNetwork, wispSource.replace(BARE_WISP, `"../wisp-client.js"`));

// The SDK fetches packages from https://registry.wasmer.io (GraphQL) and
// https://cdn.wasmer.io (.webc files) straight from the browser. Those
// cross-origin calls fail for some visitors (Firefox reports "NetworkError
// when attempting to fetch resource": blocked by a network, an extension or
// tracking protection), so every Request the SDK builds is pointed at the
// site's own origin instead, which proxies them (worker/index.js; next.config
// rewrites under `next dev`).
const sdkGlue = path.join(wasmerOut, "pkg", "wasmer_sdk_js.js");
const glueSource = readFileSync(sdkGlue, "utf8");
const NEW_REQUEST = "new Request(getStringFromWasm0(arg0, arg1), arg2)";
if (glueSource.split(NEW_REQUEST).length !== 2) {
  throw new Error("@wasmer/sdk: Request constructor not found — update prepare-runtimes");
}
const proxyUrl = `function wasmerSameOriginUrl(url) {
    for (const [upstream, local] of [
        ["https://registry.wasmer.io/", "/wasmer-registry/"],
        ["https://cdn.wasmer.io/", "/wasmer-cdn/"],
    ]) {
        if (url.startsWith(upstream)) {
            return new URL(local + url.slice(upstream.length), globalThis.location.origin).href;
        }
    }
    return url;
}
`;
writeFileSync(
  sdkGlue,
  proxyUrl +
    glueSource.replace(
      NEW_REQUEST,
      "new Request(wasmerSameOriginUrl(getStringFromWasm0(arg0, arg1)), arg2)",
    ),
);

// --- Monaco (AMD build) -------------------------------------------------------
const monacoDir = path.join(root, "node_modules", "monaco-editor");
cpSync(path.join(monacoDir, "min", "vs"), path.join(out, "monaco", "vs"), {
  recursive: true,
  filter: (src) => !skip(src),
});

if (!existsSync(path.join(out, "react", "react-all.js"))) {
  throw new Error("React vendor bundle was not produced");
}
console.log("✓ runtimes prepared in public/runtimes");
