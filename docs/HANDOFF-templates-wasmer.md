# Handoff: Vite templates on Wasmer (branch `templates-wasmer`)

## Goal (from the user)
Header "Templates" → `/templates` lists the Vite (create-vite) templates →
click one → `/templates/<slug>/` runs that template as a real Vite dev server
in the browser with the Wasmer JS SDK (`@wasmer/sdk`). Work only on branch
`templates-wasmer`. Features are done waterfall-style: build one, QA it,
then the next; deploy a Cloudflare preview after each.

## Status
| # | Feature | State |
|---|---------|-------|
| F1 | Template catalog (`scripts/prepare-templates.mjs` → `public/runtimes/templates/<slug>.json`, metadata `src/lib/templates.ts`) | ✅ done, committed |
| F2 | Header Templates link (`TopNav.tsx`) + `/templates` page + sitemap | ✅ done, committed |
| F3 | `/templates/[template]` page: file tree + Monaco (self-hosted), COOP/COEP (`public/_headers`, dev headers in `next.config.ts`), Wasmer SDK self-hosted by `scripts/prepare-runtimes.mjs` | ✅ done, committed |
| F4 | Run the template in Wasmer in the page: `src/lib/wasmer/template-sandbox.ts`, `src/components/templates/use-template-sandbox.ts`, preview/terminal UI in `TemplatePlayground.tsx` | ✅ vanilla + react verified (Chromium, via `wrangler dev`) |
| F5 | Cloudflare preview deployment | ❌ blocked (see below) |

### F4 — fixes (after the first QA)
- **Workers blocked**: the SDK's worker scripts (`/runtimes/wasmer/*`) lacked
  COEP/CORP, so the cross-origin isolated page refused to start them (the
  "exit code 1" after ~8 s). `public/_headers` + dev `headers()` now cover them.
- **Registry `NetworkError`** (Firefox, user's preview): the browser couldn't
  reach `registry.wasmer.io`. `prepare-runtimes.mjs` patches the SDK glue so
  every `Request` to `registry.wasmer.io` / `cdn.wasmer.io` goes to the same
  origin (`/wasmer-registry/graphql`, `/wasmer-cdn/webcimages/<sha>.webc`),
  proxied by `worker/index.js` (`run_worker_first` in `wrangler.jsonc`) and by
  dev rewrites in `next.config.ts`. Verified with direct wasmer.io requests
  blocked in Playwright.
- The preview iframe still uses Wasmer's managed host `default.local.wasmer.site`.

### F4 — what failed in the first QA (kept for history)
Local QA (static build served with the `_headers` rules, Playwright Chromium
with `ignoreHTTPSErrors`): `/templates/vanilla/` is cross-origin isolated
(`crossOriginIsolated === true`) but the status goes to **"Stopped" after ~8 s**
and the preview is empty. Next step: open the Terminal tab text (or log
`sandbox.logs`) to see the error. Likely suspects:
- `command("node", [".playground/start.cjs"], { cwd: "/workspace" })` — check
  the SDK's `command(selector, args, options)` signature / cwd handling.
- `process.wait()` resolving early (stdin "closed"?) → the `exited` race in
  `TemplateSandbox.start` throws.
- Edge.js package pin `wasmer/edgejs@=0.2.5` (R&D used `wasmer/edgejs@0.2.0`,
  which resolved to 0.2.5).
The same start script works in the R&D harness when run via
`sandbox.command('bash',['-c','cd /workspace; node .playground/start.cjs']).spawn({stdout:'pipe',stderr:'pipe'})`
with `network: {mode:'http'}` and `env: {HOME:'/tmp'}` — compare against that.

## R&D findings (verified in headless Chromium)
- Edge.js (`wasmer/edgejs`) gives Node v24 + `npm` (actually **pnpm 10**) in the browser. Needs a cross-origin isolated page.
- No outbound TCP in the browser. Instead of a WISP proxy, `scripts/sandbox/start.cjs` runs a **local npm registry bridge**: Edge.js compiles `new Function` in the host worker realm, so `new Function("return self.fetch")()` is the browser's fetch; registry.npmjs.org sends CORS headers. pnpm installs via `--registry=http://127.0.0.1:4873/`.
- **Vite 8 doesn't work** (Rolldown needs `node:wasi`) → templates are pinned to **Vite 7.3.8** with pnpm overrides `esbuild → esbuild-wasm@0.25.12`, `rollup → @rollup/wasm-node@4.70.0`; `@vitejs/plugin-react@^5.2.0`, `@sveltejs/vite-plugin-svelte@^6.2.4`; oxlint / TS 7 / vue-tsc / svelte-check dropped.
- Edge.js quirks patched in `start.cjs` after install: esbuild-wasm launcher (`new Function` realm, `fs.open(…, 0)` EINVAL, TextDecoder on wasm-memory views), `@preact/preset-vite` (`new Function("return import()")`), svelte compiler (**ESM live bindings are not supported** by Edge.js → use svelte's bundled `compiler/index.js` via an ESM wrapper).
- `fs.watch` → ENOSYS: Vite runs with `watch.usePolling`. The preview host can't proxy WebSockets: `ws: false`, the page reloads the iframe after a save.
- `sandbox.ports.expose(5173)` uses Wasmer's managed host `https://default.local.wasmer.site/` → `server.createIframe()`.
- Verified rendering via the harness: vanilla, vanilla-ts, react, react-ts, vue, vue-ts, svelte (after patch), preact (after patch). **Not yet verified: preact-ts, svelte-ts (should work with the same patches), solid, solid-ts (solid 2 + @solidjs/vite-plugin 3 expects Vite 8), lit, lit-ts, qwik, qwik-ts.**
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
