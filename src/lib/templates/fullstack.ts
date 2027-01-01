import type { LanguageDef } from "../languages";

const FRAMEWORK = {
  group: "template",
  kind: "web",
  install: "npm install",
  run: "npm run dev",
} as const;

const STYLE = (color: string) => `body {
  font-family: system-ui, sans-serif;
  padding: 2rem;
  color: #1f2937;
}

h1 {
  color: ${color};
}

button {
  padding: 0.5rem 1rem;
  border: none;
  background: ${color};
  color: white;
  cursor: pointer;
}
`;

export const sveltekit: LanguageDef = {
  ...FRAMEWORK,
  slug: "sveltekit",
  name: "SvelteKit",
  icon: "Svelte",
  monogram: "SK",
  color: "#FF3E00",
  entry: "src/routes/+page.svelte",
  starter: [
    {
      path: "src/routes/+page.svelte",
      content: `<script>
  let { data } = $props();
  let count = $state(0);
</script>

<h1>Hello, SvelteKit</h1>
<p>{data.message}</p>
<button onclick={() => count++}>Clicked {count} times</button>
<p><a href="/about">About page</a></p>
`,
    },
    {
      path: "src/routes/+page.server.js",
      content: `export function load() {
  return { message: "This text comes from +page.server.js" };
}
`,
    },
    {
      path: "src/routes/about/+page.svelte",
      content: `<h1>About</h1>
<p>Each folder in src/routes/ with a +page.svelte is a route.</p>
<a href="/">Back home</a>
`,
    },
    {
      path: "src/routes/+layout.svelte",
      content: `<script>
  import "../style.css";

  let { children } = $props();
</script>

{@render children()}
`,
    },
    { path: "src/style.css", content: STYLE("#ea580c") },
    {
      path: "src/app.html",
      content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    %sveltekit.head%
  </head>
  <body>
    <div>%sveltekit.body%</div>
  </body>
</html>
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "sveltekit-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite dev --configLoader native",
    "build": "vite build --configLoader native"
  },
  "devDependencies": {
    "@sveltejs/kit": "3.7.1",
    "@sveltejs/vite-plugin-svelte": "7.4.0",
    "svelte": "5.64.0",
    "vite": "8.4.6"
  }
}
`,
    },
    {
      path: "vite.config.js",
      content: `import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [sveltekit()],
});
`,
    },
  ],
};

export const astro: LanguageDef = {
  ...FRAMEWORK,
  slug: "astro",
  name: "Astro",
  icon: "Astro",
  monogram: "A",
  color: "#BC52EE",
  entry: "src/pages/index.astro",
  starter: [
    {
      path: "src/pages/index.astro",
      content: `---
import Layout from "../components/Layout.astro";

const languages = ["HTML", "CSS", "JavaScript"];
---

<Layout title="Astro App">
  <h1>Hello, Astro</h1>
  <p>The code between the --- lines runs on the server.</p>
  <ul>
    {languages.map((language) => <li>{language}</li>)}
  </ul>
  <p><a href="/about">About page</a></p>
</Layout>
`,
    },
    {
      path: "src/pages/about.astro",
      content: `---
import Layout from "../components/Layout.astro";
---

<Layout title="About">
  <h1>About</h1>
  <p>Each file in src/pages/ is a route.</p>
  <a href="/">Back home</a>
</Layout>
`,
    },
    {
      path: "src/components/Layout.astro",
      content: `---
const { title } = Astro.props;
---

<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{title}</title>
  </head>
  <body>
    <slot />
  </body>
</html>

<style is:global>
  body {
    font-family: system-ui, sans-serif;
    padding: 2rem;
    color: #1f2937;
  }

  h1 {
    color: #7c3aed;
  }
</style>
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "astro-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "astro dev",
    "build": "astro build"
  },
  "dependencies": {
    "astro": "5.18.2"
  }
}
`,
    },
    {
      path: "astro.config.mjs",
      content: `import { defineConfig } from "astro/config";

export default defineConfig({
  devToolbar: { enabled: false },
});
`,
    },
  ],
};
