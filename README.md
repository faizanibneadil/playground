# Code Playground

A free code playground that runs entirely in the browser. Every project runs on
[Vivari](https://www.npmjs.com/package/@vivari/core), which provides Node.js, npm, Python and a
terminal inside the tab. There is no server, no account and no API key.

## Development

```bash
pnpm install
pnpm dev
```

Open <http://app.localhost:3000>, not plain `localhost`: Python doesn't start there, because
Vivari takes that address for its own.

```bash
pnpm test        # unit tests
pnpm check       # Biome
pnpm build       # static site in out/
pnpm deploy:code # build and deploy to Cloudflare Workers static assets
```

## How it fits together

- `src/lib/languages.ts`: every language and template, with its starter files and the command Run types.
- `src/lib/vivari/`: starts Vivari and keeps its files and the editor's in step.
- `src/context/playground-context.tsx`: the open project. It is kept in `localStorage`, one draft per language.
- `src/components/playground/`: the panels; `src/lib/layout.ts` places them.
- `scripts/prepare-vivari.mjs`: copies Vivari's own files into `public/` before `dev` and `build`.

Vivari needs every page to be cross-origin isolated (`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp`). `next.config.ts` sends these headers in development and
`public/_headers` in production.
