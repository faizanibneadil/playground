# Handoff: Vite templates on Wasmer (branch `templates-wasmer`)

## Goal (from the user)
Header "Templates" → `/templates` lists the Vite (create-vite) templates →
click one → `/templates/<slug>/` runs that template as a real Vite dev server
in the browser with the Wasmer JS SDK (`@wasmer/sdk`). Work only on branch
`templates-wasmer`. Features are done waterfall-style: build one, QA it,
then the next; deploy a Cloudflare preview after each.

## Templates live in the main playground (2026-12-14)
The user doesn't want a separate template playground. Templates now open in
the same playground as the languages (Files, Editor, Agent, Theory, Shortcuts
all as before):
- `src/lib/languages.ts`: a template is a playground "language" with slug
  `templates/<slug>` and runtime `vite`; its starter is the template's
  editable files, registered by `loadTemplate` (`src/lib/template-files.ts`).
- `/templates/<slug>/` renders `TemplateWorkspace`: loads the bundle, then
  `PlaygroundProvider` + `TemplateRunProvider` (support check, COI reload,
  Wasmer sandbox above the panels) + the normal `Playground`.
- The Preview/Output slot is `TemplateOutputPanel` (preview + terminal,
  restart, reload); unsupported browsers see `TemplateUnsupported` there.
- The Languages panel ("Languages & templates") lists all 16 templates under
  a Templates heading. Moving between a template and a language is a full
  page load (template pages are cross-origin isolated).
- Removed: `TemplatePlayground`, `TemplateFileTree`, the `/templates`
  listing (now a redirect to `/templates/react/`). Header Templates →
  `/templates/react/`.

## Status
| # | Feature | State |
|---|---------|-------|
| F1 | Template catalog (`scripts/prepare-templates.mjs` → `public/runtimes/templates/<slug>.json`, metadata `src/lib/templates.ts`) | ✅ done, committed |
| F2 | Header Templates link (`TopNav.tsx`) + `/templates` page + sitemap | ✅ done, committed |
| F3 | `/templates/[template]` page (now the main playground, see above): Monaco self-hosted, COOP/COEP (`public/_headers`, dev headers in `next.config.ts`), Wasmer SDK self-hosted by `scripts/prepare-runtimes.mjs` | ✅ done, committed |
| F4 | Run the template in Wasmer in the page: `src/lib/wasmer/template-sandbox.ts`, `src/components/templates/use-template-sandbox.ts`, preview/terminal UI in `TemplatePlayground.tsx` | ✅ done — all 16 templates boot; edit → preview reload verified |
| F5 | Cloudflare preview deployment | ❌ blocked (see below) |

### F4 — what was wrong (fixed)
- **Workers blocked by COEP.** `_headers` only isolated `/templates/*`; the
  SDK's worker scripts under `/runtimes/wasmer/` had no COEP header, so the
  isolated page couldn't start them (`ERR_BLOCKED_BY_RESPONSE`). Every
  command then exited with code 1 and no output ("Stopped" after ~8 s).
  `/runtimes/wasmer/*` now gets COOP/COEP too (`public/_headers`,
  `next.config.ts` for `next dev`). The `command(…, {cwd})` signature and
  the `edgejs@=0.2.5` pin were fine.
- **Edits didn't reach the preview.** `sandbox.fs.writeText` from the host
  keeps the file's mtime, and Vite's polling watcher (chokidar) only reports
  changes when the mtime moves. `writeFile` now writes to the absolute
  `/workspace/…` path and runs `touch -m` inside the sandbox.
- **Solid.** `@solidjs/vite-plugin` 3 needs Vite 8 (`withFilter`, Oxc,
  native compiler). `start.cjs` swaps its entry for a Babel-based plugin
  (`@babel/core` + `@solidjs/babel-plugin@2.0.3`, added to the solid
  templates by `prepare-templates.mjs`).
- **Registry `NetworkError`** (seen in Firefox on the preview: "Could not
  fetch https://registry.wasmer.io/graphql … NetworkError"): the browser
  couldn't reach wasmer.io directly. `prepare-runtimes.mjs` patches the SDK
  glue so every `Request` to `registry.wasmer.io` / `cdn.wasmer.io` goes to
  the same origin (`/wasmer-registry/graphql`,
  `/wasmer-cdn/webcimages/<sha>.webc`), proxied by `worker/index.js`
  (`run_worker_first` in `wrangler.jsonc`) and by dev rewrites in
  `next.config.ts`. Verified via `wrangler dev` with direct wasmer.io
  requests blocked in Playwright (vanilla, react boot and render). The
  preview iframe still uses Wasmer's managed host `default.local.wasmer.site`.

### QA (static build + `_headers`, Playwright Chromium)
Running + rendered: vanilla, vanilla-ts, react, react-ts, vue, vue-ts,
svelte, svelte-ts, preact, preact-ts, solid, solid-ts, lit, lit-ts, qwik,
qwik-ts (cold install 10–30 s). Edit → reload checked on vanilla, solid,
solid-ts.

## R&D findings (verified in headless Chromium)
- Edge.js (`wasmer/edgejs`) gives Node v24 + `npm` (actually **pnpm 10**) in the browser. Needs a cross-origin isolated page.
- No outbound TCP in the browser. Instead of a WISP proxy, `scripts/sandbox/start.cjs` runs a **local npm registry bridge**: Edge.js compiles `new Function` in the host worker realm, so `new Function("return self.fetch")()` is the browser's fetch; registry.npmjs.org sends CORS headers. pnpm installs via `--registry=http://127.0.0.1:4873/`.
- **Vite 8 doesn't work** (Rolldown needs `node:wasi`) → templates are pinned to **Vite 7.3.8** with pnpm overrides `esbuild → esbuild-wasm@0.25.12`, `rollup → @rollup/wasm-node@4.70.0`; `@vitejs/plugin-react@^5.2.0`, `@sveltejs/vite-plugin-svelte@^6.2.4`; oxlint / TS 7 / vue-tsc / svelte-check dropped.
- Edge.js quirks patched in `start.cjs` after install: esbuild-wasm launcher (`new Function` realm, `fs.open(…, 0)` EINVAL, TextDecoder on wasm-memory views), `@preact/preset-vite` (`new Function("return import()")`), svelte compiler (**ESM live bindings are not supported** by Edge.js → use svelte's bundled `compiler/index.js` via an ESM wrapper).
- `fs.watch` → ENOSYS: Vite runs with `watch.usePolling`. The preview host can't proxy WebSockets: `ws: false`, the page reloads the iframe after a save.
- `sandbox.ports.expose(5173)` uses Wasmer's managed host `https://default.local.wasmer.site/` → `server.createIframe()`.
- All 16 templates verified in the playground page (see QA above).
- Test-environment-only notes (cloud container): Chromium needs `ignoreHTTPSErrors` (TLS-intercepting proxy); jsDelivr is blocked (hence Monaco self-hosted — also needed for COEP).

## Cloudflare preview (F5) — blocked, needs the user
- Worker `code` (account `a317cace66de2f6a10d8198717c4a6d4`, subdomain `faizanibneadil1`). Workers Builds is connected to GitHub but the trigger only builds `main`; the worker's preview URLs are **disabled** (`previews_enabled: false`).
- `wrangler.jsonc` now has `"workers_dev": false, "preview_urls": true`.
- From the cloud session: the API call to enable previews was blocked by the permission classifier, and `wrangler versions upload` fails at asset upload (proxy swaps the upload JWT → 401).
- User action needed: in the Cloudflare dashboard → Workers → `code` → Settings → Builds: enable **non-production branch builds** (deploy command `npx wrangler versions upload`), and enable **Preview URLs** under Domains & Routes. Then pushing `templates-wasmer` produces `https://templates-wasmer-code.faizanibneadil1.workers.dev`.

## Conventions
- Read `AGENTS.md` (Next.js 16, docs in `node_modules/next/dist/docs/`). Static export (`output: "export"`). React Compiler on — no manual memo.
- `pnpm build` runs `prepare-runtimes` + `prepare-templates`. Lint only the files you touch: `npx biome check --write <files>` (don't format unrelated `src/components/ui/*`). `npx tsc --noEmit -p .`.
- Commit messages: conventional (`feat(templates): …`).
