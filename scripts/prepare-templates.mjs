// Builds public/runtimes/templates/<slug>.json from the official create-vite
// templates (the `create-vite` devDependency), so the site serves them itself.
// Runs automatically before `dev` and `build` (see package.json).
//
// Each template runs inside a Wasmer sandbox in the browser (Edge.js, a
// Node.js-compatible runtime on WASIX). Native addons can't run there, so
// package.json is adjusted to versions that work with pure JavaScript/Wasm:
//   - Vite 7 instead of Vite 8: Vite 8 bundles with Rolldown, whose only
//     non-native build needs node:wasi, which Edge.js doesn't provide.
//   - esbuild → esbuild-wasm and rollup → @rollup/wasm-node via pnpm
//     overrides (Edge.js ships pnpm as `npm`).
//   - plugins pinned to their last Vite 7-compatible majors; Solid's plugin
//     (Vite 8 only) is swapped for a Babel-based one by start.cjs.
//   - native, dev-only tools (oxlint, TypeScript 7, vue-tsc, svelte-check)
//     are dropped: they only matter for `build`/lint, not the dev server.
// Every template also gets .playground/start.cjs (from scripts/sandbox/),
// which installs the dependencies and starts Vite inside the sandbox.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const createViteDir = path.dirname(require.resolve("create-vite/package.json"));
const out = path.join(root, "public", "runtimes", "templates");
const startScript = readFileSync(
  path.join(root, "scripts", "sandbox", "start.cjs"),
  "utf8",
);

const VITE_VERSION = "7.3.8";
const OVERRIDES = {
  esbuild: "npm:esbuild-wasm@0.25.12",
  rollup: "npm:@rollup/wasm-node@4.70.0",
};
/** Plugin versions whose majors still support Vite 7. */
const PLUGIN_VERSIONS = {
  "@vitejs/plugin-react": "^5.2.0",
  "@sveltejs/vite-plugin-svelte": "^6.2.4",
};
/**
 * @solidjs/vite-plugin 3 is built on Vite 8 (Rolldown/Oxc APIs, a native
 * compiler). start.cjs swaps it for a small Babel-based plugin, which needs
 * Solid's Babel compiler (pinned to the solid-js release, as it asks).
 */
const SOLID_BABEL_DEPENDENCIES = {
  "@babel/core": "^7.29.17",
  "@solidjs/babel-plugin": "2.0.3",
};
const DROPPED_DEV_DEPENDENCIES = ["oxlint", "vue-tsc", "svelte-check"];
const BINARY = /\.(png|jpe?g|gif|webp|ico|avif|woff2?)$/i;

/** create-vite stores dotfiles with a leading underscore (npm drops dotfiles). */
const RENAMED = { _gitignore: ".gitignore", "_oxlintrc.json": ".oxlintrc.json" };

function readTree(dir, base = dir, files = {}) {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      readTree(full, base, files);
      continue;
    }
    const rel = path.relative(base, full).split(path.sep);
    rel[rel.length - 1] = RENAMED[name] ?? name;
    const buf = readFileSync(full);
    files[rel.join("/")] = BINARY.test(name)
      ? { base64: buf.toString("base64") }
      : buf.toString("utf8");
  }
  return files;
}

function adaptPackageJson(source) {
  const pkg = JSON.parse(source);
  const dev = { ...pkg.devDependencies };
  dev.vite = VITE_VERSION;
  for (const [name, version] of Object.entries(PLUGIN_VERSIONS)) {
    if (dev[name]) dev[name] = version;
  }
  if (dev["@solidjs/vite-plugin"]) Object.assign(dev, SOLID_BABEL_DEPENDENCIES);
  for (const name of DROPPED_DEV_DEPENDENCIES) delete dev[name];
  // TypeScript 7 is the native (Go) compiler; 6.x is plain JavaScript.
  if (dev.typescript?.startsWith("~7")) delete dev.typescript;
  pkg.devDependencies = dev;
  pkg.scripts = { ...pkg.scripts, build: "vite build" };
  delete pkg.scripts.lint;
  pkg.pnpm = { ...pkg.pnpm, overrides: { ...pkg.pnpm?.overrides, ...OVERRIDES } };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const templates = readdirSync(createViteDir).filter((name) =>
  name.startsWith("template-"),
);
if (templates.length === 0) throw new Error(`No templates found in ${createViteDir}`);
for (const dir of templates) {
  const slug = dir.slice("template-".length);
  const files = readTree(path.join(createViteDir, dir));
  delete files[".oxlintrc.json"];
  files["package.json"] = adaptPackageJson(files["package.json"]);
  files[".playground/start.cjs"] = startScript;
  writeFileSync(path.join(out, `${slug}.json`), JSON.stringify({ slug, files }));
}
console.log(`✓ ${templates.length} Vite templates prepared in public/runtimes/templates`);
