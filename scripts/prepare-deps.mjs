// Packs the node_modules of each npm template into public/vendor/depcache/, so a
// first visit unpacks one file instead of running npm install (Vivari reads
// index.json there by itself, see ensureDeps). Runs after prepare-vivari.mjs.
//
//   node scripts/prepare-deps.mjs          install from scripts/locks/ and pack
//   node scripts/prepare-deps.mjs --lock   after changing a template's package.json:
//                                          resolve scripts/locks/<slug>.json again
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { build } from "esbuild";

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const locks = path.join(root, "scripts", "locks");
const cache = path.join(root, "node_modules", ".cache", "deps");
const out = path.join(root, "public", "vendor", "depcache");
const npmCli = path.join(root, "node_modules", "npm", "bin", "npm-cli.js");

// These ship native binaries only. Inside the VM, Vivari hands npm the WebAssembly
// build under the same name; a lockfile has to name it itself.
const WASM = {
  esbuild: "esbuild-wasm",
  lightningcss: "lightningcss-wasm",
  rollup: "@rollup/wasm-node",
};

const bundle = await build({
  entryPoints: [path.join(root, "src/lib/languages.ts")],
  bundle: true,
  format: "esm",
  write: false,
});
const { LANGUAGES } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
const templates = LANGUAGES.flatMap(({ slug, starter }) => {
  const manifest = starter.find((f) => f.path === "package.json")?.content;
  return manifest && /"(devD|d)ependencies"/.test(manifest) ? [{ slug, manifest }] : [];
});

/** Runs npm for the VM's platform. --force: the WebAssembly packages refuse ours. */
const npm = (cwd, ...args) =>
  run(
    process.execPath,
    [
      npmCli,
      ...args,
      "--cpu=wasm32",
      "--os=linux",
      "--force",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--registry=https://registry.npmjs.org/",
    ],
    { cwd, maxBuffer: 1 << 26 },
  );

async function inTempDir(files, fn) {
  const dir = mkdtempSync(path.join(tmpdir(), "playground-deps-"));
  try {
    for (const [name, text] of Object.entries(files))
      writeFileSync(path.join(dir, name), text);
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function resolveLock({ slug, manifest }) {
  const resolve = (text) =>
    inTempDir({ "package.json": text }, async (dir) => {
      await npm(dir, "install", "--package-lock-only");
      return readFileSync(path.join(dir, "package-lock.json"), "utf8");
    });
  let lock = await resolve(manifest);
  const overrides = {};
  for (const [key, { version }] of Object.entries(JSON.parse(lock).packages)) {
    const names = key
      .split("node_modules/")
      .slice(1)
      .map((n) => n.replace(/\/$/, ""));
    const name = names.pop();
    if (!Object.hasOwn(WASM, name)) continue;
    const parent = names.reduce((o, n) => {
      o[n] ??= {};
      return o[n];
    }, overrides);
    parent[name] = `npm:${WASM[name]}@${version}`;
  }
  if (Object.keys(overrides).length)
    lock = await resolve(JSON.stringify({ ...JSON.parse(manifest), overrides }));
  writeFileSync(path.join(locks, `${slug}.json`), lock);
  console.log(`✓ locked ${slug}`);
}

// Left out of the snapshots: source maps, and the parts of Next.js that cannot run in
// the VM (Turbopack) or only run behind experimental flags. They keep Next.js under
// Cloudflare's 25 MiB per file. Vite's own esbuild goes for Astro: it brings a second
// copy, and Vite works with that one.
const UNUSED =
  /\.map$|^next\/dist\/(docs|bundle-analyzer)\/|^next\/dist\/compiled\/.*(turbo|experimental)|^vite\/node_modules\/esbuild\//;

/** Vivari's archive: u32le header length, JSON header, then all file contents. */
function pack(dir) {
  const entries = [];
  const bodies = [];
  let offset = 0;
  const add = (p) => {
    const file = path.join(dir, p);
    const stat = lstatSync(file);
    const m = stat.mode & 0o7777;
    if (stat.isSymbolicLink()) entries.push({ p, k: "l", m, t: readlinkSync(file) });
    else if (stat.isDirectory()) {
      entries.push({ p, k: "d", m });
      for (const name of readdirSync(file).sort()) add(p ? `${p}/${name}` : name);
    } else if (!UNUSED.test(p)) {
      const body = readFileSync(file);
      entries.push({ p, k: "f", m, o: offset, l: body.length });
      offset += body.length;
      bodies.push(body);
    }
  };
  add("");
  return frame({ v: 1, entries }, ...bodies);
}

function frame(header, ...bodies) {
  const head = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(head.length);
  return Buffer.concat([length, head, ...bodies]);
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

async function snapshot({ slug, manifest }) {
  const lock = readFileSync(path.join(locks, `${slug}.json`), "utf8");
  const name = `${slug}-${sha256(manifest + lock + PACK_VERSION).slice(0, 12)}.bin`;
  const file = path.join(cache, name);
  if (!existsSync(file)) {
    await inTempDir(
      { "package.json": manifest, "package-lock.json": lock },
      async (dir) => {
        await npm(dir, "ci");
        const archive = pack(path.join(dir, "node_modules"));
        const body = await promisify(gzip)(archive, { level: 9 });
        writeFileSync(`${file}.tmp`, frame({ v: 2, c: "gz" }, body));
        renameSync(`${file}.tmp`, file);
      },
    );
  }
  const bytes = lstatSync(file).size;
  // Cloudflare refuses static files over 25 MiB.
  if (bytes > 25 * 1024 * 1024)
    throw new Error(
      `prepare-deps: ${slug} is ${(bytes / 1048576).toFixed(1)} MiB, over 25`,
    );
  cpSync(file, path.join(out, name));
  console.log(`✓ ${slug} dependencies, ${(bytes / 1048576).toFixed(1)} MiB`);
  return [
    `npm:package.json:${sha256(manifest)}`,
    { asset: `vendor/depcache/${name}`, bytes },
  ];
}
// Bump when pack() changes, so cached snapshots are built again.
const PACK_VERSION = "1";

if (process.argv.includes("--lock")) {
  const only = process.argv.slice(2).filter((a) => a !== "--lock");
  mkdirSync(locks, { recursive: true });
  for (const t of templates)
    if (!only.length || only.includes(t.slug)) await resolveLock(t);
} else {
  mkdirSync(cache, { recursive: true });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const index = await Promise.all(templates.map(snapshot));
  writeFileSync(path.join(out, "index.json"), JSON.stringify(Object.fromEntries(index)));
}
