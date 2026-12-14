// Runs inside the Wasmer browser sandbox (Edge.js, a Node.js-compatible
// runtime on WASIX) as `node .playground/start.cjs`, from /workspace:
//   1. starts a local npm registry bridge (host fetch → registry.npmjs.org),
//   2. installs dependencies through it (Edge.js ships pnpm as `npm`),
//   3. patches packages around Edge.js quirks (see COMPAT PATCHES),
//   4. starts the Vite dev server on port 5173.
// scripts/prepare-templates.mjs bundles this file into every template.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const WORKSPACE = "/workspace";
const PORT = 5173;
const REGISTRY_PORT = 4873;
const UPSTREAM = "https://registry.npmjs.org";
const LOCAL_REGISTRY = `http://127.0.0.1:${REGISTRY_PORT}`;

const log = (msg) => console.log(`\x1b[36m[playground]\x1b[0m ${msg}`);

// ---------------------------------------------------------------------------
// npm registry bridge
// ---------------------------------------------------------------------------
// The browser sandbox has no outbound TCP. Edge.js compiles `new Function`
// bodies in the host (browser worker) realm, which gives us the browser's own
// fetch(); registry.npmjs.org answers it with CORS headers. Tarball URLs in
// metadata are rewritten so they come back through the bridge too.
const hostFetch = new Function("return self.fetch.bind(self)")();

function startRegistryBridge() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const isTarball = req.url.endsWith(".tgz");
        const accept = !isTarball && req.headers.accept ? req.headers.accept : "*/*";
        const upstream = await hostFetch(UPSTREAM + req.url, { headers: { accept } });
        const type = upstream.headers.get("content-type") || "application/octet-stream";
        let body = Buffer.from(await upstream.arrayBuffer());
        if (type.includes("json")) {
          body = Buffer.from(
            body.toString("utf8").split(`${UPSTREAM}/`).join(`${LOCAL_REGISTRY}/`),
          );
        }
        res.writeHead(upstream.status, {
          "content-type": type,
          "content-length": body.length,
        });
        res.end(body);
      } catch (error) {
        res.writeHead(502, { "content-type": "text/plain" });
        res.end(String(error?.message ?? error));
      }
    });
    server.on("error", reject);
    server.listen(REGISTRY_PORT, "127.0.0.1", resolve);
  });
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: WORKSPACE,
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args[0]} exited with ${code}`)),
    );
  });
}

// ---------------------------------------------------------------------------
// COMPAT PATCHES — Edge.js differs from Node.js in three ways that matter
// (and Solid's Vite plugin needs Vite 8, see patchSolidVitePlugin):
//   a. `new Function` bodies run in the host realm: no `process`/`require`,
//      a different `globalThis`, and `import()` resolves like a browser.
//   b. fs.open() rejects the numeric O_RDONLY flag (0).
//   c. ES module exports are not live bindings: `export let x` that is
//      reassigned later keeps its first value for importers.
// ---------------------------------------------------------------------------
const MARK = "/*playground-edge-patched*/";
const modulePath = (...parts) => path.join(WORKSPACE, "node_modules", ...parts);

function patchFile(file, transform) {
  if (!fs.existsSync(file)) return false;
  const source = fs.readFileSync(file, "utf8");
  if (source.includes(MARK)) return false;
  const patched = transform(source);
  if (patched === source) return false;
  fs.writeFileSync(file, patched);
  return true;
}

/** esbuild-wasm (aliased as `esbuild`): its Go launcher hits a, b and views over wasm memory. */
function patchEsbuildWasm() {
  const dir = modulePath("esbuild");
  if (!fs.existsSync(path.join(dir, "wasm_exec.js"))) return;
  const prelude = `${MARK}
globalThis.process = process; globalThis.require = require; globalThis.fs = require("fs");
{ const open = globalThis.fs.open; globalThis.fs.open = function (p, flags, ...rest) { return open.call(this, p, flags === 0 ? "r" : flags, ...rest); }; }
globalThis.performance ??= require("perf_hooks").performance; globalThis.crypto ??= require("crypto").webcrypto;
globalThis.TextEncoder = require("util").TextEncoder;
{ const TD = require("util").TextDecoder; globalThis.TextDecoder = class extends TD { decode(v, o) { return super.decode(v && ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice() : v, o); } }; }
`;
  patchFile(path.join(dir, "wasm_exec.js"), (s) => prelude + s);
  // Compile the launcher as a CommonJS module (node realm) instead of `new Function`.
  patchFile(path.join(dir, "bin", "esbuild"), (s) =>
    s.replace(
      "const wrapper = new Function('require', 'WebAssembly', code);",
      `${MARK}const __m = new module_(wasm_exec_node, module); __m.filename = wasm_exec_node; __m.paths = module_._nodeModulePaths(path.dirname(wasm_exec_node)); __m._compile('module.exports = function (require, WebAssembly) {' + code.replace(/globalThis\\.TextDecoder = [^;]+;/, '') + '\\n};', wasm_exec_node); const wrapper = __m.exports;`,
    ),
  );
}

/** @preact/preset-vite loads zimmerframe with `new Function("return import(…)")` (a). */
function patchPreactPreset() {
  for (const file of [
    modulePath("@preact", "preset-vite", "dist", "esm", "transform-hook-names.mjs"),
    modulePath("@preact", "preset-vite", "dist", "cjs", "transform-hook-names.js"),
  ]) {
    patchFile(file, (s) =>
      s.replace(
        'new Function("specifier", "return import(specifier)")',
        `${MARK}((specifier) => import(specifier))`,
      ),
    );
  }
}

/**
 * svelte/compiler's ESM sources keep compiler state in `export let` (c).
 * Point the package's ESM entry at its pre-bundled build instead, whose
 * modules share one scope.
 */
function patchSvelteCompiler() {
  const dir = modulePath("svelte");
  const bundle = path.join(dir, "compiler", "index.js");
  const pkgFile = path.join(dir, "package.json");
  if (!fs.existsSync(bundle) || !fs.existsSync(pkgFile)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  const entry = pkg.exports?.["./compiler"];
  if (!entry || entry.default === "./compiler/index.mjs") return;
  const names = Object.keys(require(bundle)).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  fs.writeFileSync(
    path.join(dir, "compiler", "index.mjs"),
    `${MARK}
import { createRequire } from "node:module";
const compiler = createRequire(import.meta.url)("./index.js");
export const { ${names.join(", ")} } = compiler;
export default compiler;
`,
  );
  entry.default = "./compiler/index.mjs";
  fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
}

/**
 * @solidjs/vite-plugin 3 needs Vite 8 (withFilter, Oxc, a native compiler).
 * Replace its entry with a minimal plugin: Vite's esbuild strips TypeScript
 * and keeps JSX, then Solid's Babel compiler (@solidjs/babel-plugin, added
 * to the template by scripts/prepare-templates.mjs) compiles the JSX.
 */
function patchSolidVitePlugin() {
  const entry = modulePath("@solidjs", "vite-plugin", "dist", "esm", "index.mjs");
  if (!fs.existsSync(modulePath("@solidjs", "babel-plugin"))) return;
  patchFile(
    entry,
    () => `${MARK}
import { createRequire } from "node:module";
const require = createRequire(${JSON.stringify(path.join(WORKSPACE, "package.json"))});
const babel = require("@babel/core");
const solidBabel = require("@solidjs/babel-plugin");
export default function solid(options = {}) {
  return {
    name: "playground:solid",
    config: () => ({
      esbuild: { jsx: "preserve" },
      resolve: { conditions: ["solid", "browser", "development"], dedupe: ["solid-js", "@solidjs/web"] },
      optimizeDeps: { include: ["solid-js", "@solidjs/web"] },
    }),
    async transform(code, id) {
      const file = id.split("?")[0];
      if (!/\\.[jt]sx$/.test(file) || file.includes("/node_modules/")) return null;
      const result = await babel.transformAsync(code, {
        filename: file,
        sourceMaps: true,
        babelrc: false,
        configFile: false,
        parserOpts: { plugins: ["jsx", "typescript"] },
        plugins: [[solidBabel, { moduleName: "@solidjs/web", generate: "dom", ...options.solid }]],
      });
      return result && { code: result.code, map: result.map };
    },
  };
}
`,
  );
}

function applyCompatPatches() {
  patchEsbuildWasm();
  patchSolidVitePlugin();
  patchPreactPreset();
  patchSvelteCompiler();
}

// ---------------------------------------------------------------------------

async function main() {
  await startRegistryBridge();
  if (!fs.existsSync(modulePath(".modules.yaml")) || process.env.PLAYGROUND_REINSTALL) {
    log("Installing dependencies…");
    await run("npm", [
      "install",
      `--registry=${LOCAL_REGISTRY}/`,
      "--reporter=append-only",
    ]);
  }
  applyCompatPatches();
  log("Starting Vite…");
  const { createServer } = await import(modulePath("vite", "dist", "node", "index.js"));
  const server = await createServer({
    root: WORKSPACE,
    plugins: [consoleBridgePlugin()],
    // fs.watch is not implemented by the sandbox: poll for changes. The
    // preview's HTTP host can't carry WebSockets, so no HMR socket either:
    // the playground reloads the preview after a save.
    server: {
      host: "0.0.0.0",
      port: PORT,
      strictPort: true,
      allowedHosts: true,
      ws: false,
      watch: { usePolling: true, interval: 300 },
    },
  });
  await server.listen();
  log(`Vite dev server ready on port ${PORT}`);
}

/**
 * Puts the playground's console bridge (.playground/console-bridge.js,
 * written by the page) first in every HTML page, so console.* calls and
 * uncaught errors in the preview reach the playground's Console section.
 */
function consoleBridgePlugin() {
  const file = path.join(WORKSPACE, ".playground", "console-bridge.js");
  return {
    name: "playground-console-bridge",
    transformIndexHtml() {
      if (!fs.existsSync(file)) return [];
      return [
        {
          tag: "script",
          children: fs.readFileSync(file, "utf8"),
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

main().catch((error) => {
  console.error(`\x1b[31m[playground] ${error?.stack ?? error}\x1b[0m`);
  process.exit(1);
});
