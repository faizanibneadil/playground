import type { LanguageDef, ProjectFile } from "../languages";

const indexHtml = (title: string, main: string): ProjectFile => ({
  path: "index.html",
  content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/${main}"></script>
  </body>
</html>
`,
});

const SCRIPTS = `"scripts": {
    "dev": "vite --configLoader native",
    "build": "vite build --configLoader native"
  }`;

const css = (color: string): ProjectFile => ({
  path: "src/style.css",
  content: `body {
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
`,
});

const VITE = {
  group: "template",
  kind: "web",
  install: "npm install",
  run: "npm run dev",
} as const;

export const tailwind: LanguageDef = {
  ...VITE,
  slug: "tailwind",
  name: "React + Tailwind",
  icon: "Tailwindcss",
  monogram: "TW",
  color: "#06B6D4",
  entry: "src/main.jsx",
  openFirst: "src/App.jsx",
  starter: [
    {
      path: "src/main.jsx",
      content: `import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";

createRoot(document.getElementById("app")).render(<App />);
`,
    },
    {
      path: "src/App.jsx",
      content: `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold text-cyan-600">Hello, Tailwind CSS</h1>
      <p className="mt-2 text-gray-600">Change the classes in src/App.jsx.</p>
      <button
        className="mt-6 rounded-lg bg-cyan-600 px-4 py-2 text-white hover:bg-cyan-700"
        onClick={() => setCount((c) => c + 1)}
      >
        Clicked {count} times
      </button>
    </main>
  );
}
`,
    },
    { path: "src/style.css", content: `@import "tailwindcss";\n` },
    indexHtml("React + Tailwind CSS", "src/main.jsx"),
    {
      path: "package.json",
      content: `{
  "name": "tailwind-app",
  "private": true,
  "type": "module",
  ${SCRIPTS},
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "4.3.5",
    "@vitejs/plugin-react": "6.4.0",
    "tailwindcss": "4.3.5",
    "vite": "8.4.6"
  }
}
`,
    },
    {
      path: "vite.config.js",
      content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
`,
    },
  ],
};

export const vue: LanguageDef = {
  ...VITE,
  slug: "vue",
  name: "Vue",
  icon: "Vuedotjs",
  monogram: "V",
  color: "#4FC08D",
  entry: "src/main.js",
  openFirst: "src/App.vue",
  starter: [
    {
      path: "src/main.js",
      content: `import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";

createApp(App).mount("#app");
`,
    },
    {
      path: "src/App.vue",
      content: `<script setup>
import { ref } from "vue";

const count = ref(0);
</script>

<template>
  <main>
    <h1>Hello, Vue</h1>
    <p>Edit src/App.vue — the preview updates live.</p>
    <button @click="count++">Clicked {{ count }} times</button>
  </main>
</template>
`,
    },
    css("#059669"),
    indexHtml("Vue App", "src/main.js"),
    {
      path: "package.json",
      content: `{
  "name": "vue-app",
  "private": true,
  "type": "module",
  ${SCRIPTS},
  "dependencies": {
    "vue": "3.5.49"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "6.1.2",
    "vite": "8.4.6"
  }
}
`,
    },
    {
      path: "vite.config.js",
      content: `import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
});
`,
    },
  ],
};

export const svelte: LanguageDef = {
  ...VITE,
  slug: "svelte",
  name: "Svelte",
  icon: "Svelte",
  monogram: "S",
  color: "#FF3E00",
  entry: "src/main.js",
  openFirst: "src/App.svelte",
  starter: [
    {
      path: "src/main.js",
      content: `import { mount } from "svelte";
import App from "./App.svelte";
import "./style.css";

mount(App, { target: document.getElementById("app") });
`,
    },
    {
      path: "src/App.svelte",
      content: `<script>
  let count = $state(0);
</script>

<main>
  <h1>Hello, Svelte</h1>
  <p>Edit src/App.svelte — the preview updates live.</p>
  <button onclick={() => count++}>Clicked {count} times</button>
</main>
`,
    },
    css("#ea580c"),
    indexHtml("Svelte App", "src/main.js"),
    {
      path: "package.json",
      content: `{
  "name": "svelte-app",
  "private": true,
  "type": "module",
  ${SCRIPTS},
  "devDependencies": {
    "@sveltejs/vite-plugin-svelte": "7.4.0",
    "svelte": "5.64.0",
    "vite": "8.4.6"
  }
}
`,
    },
    {
      path: "vite.config.js",
      content: `import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
});
`,
    },
  ],
};

export const solid: LanguageDef = {
  ...VITE,
  slug: "solid",
  name: "Solid",
  icon: "Solid",
  monogram: "So",
  color: "#2C4F7C",
  entry: "src/main.jsx",
  openFirst: "src/App.jsx",
  starter: [
    {
      path: "src/main.jsx",
      content: `import { render } from "solid-js/web";
import App from "./App.jsx";
import "./style.css";

render(() => <App />, document.getElementById("app"));
`,
    },
    {
      path: "src/App.jsx",
      content: `import { createSignal } from "solid-js";

export default function App() {
  const [count, setCount] = createSignal(0);

  return (
    <main>
      <h1>Hello, Solid</h1>
      <p>Edit src/App.jsx — the preview updates live.</p>
      <button onClick={() => setCount((c) => c + 1)}>Clicked {count()} times</button>
    </main>
  );
}
`,
    },
    css("#2c4f7c"),
    indexHtml("Solid App", "src/main.jsx"),
    {
      path: "package.json",
      content: `{
  "name": "solid-app",
  "private": true,
  "type": "module",
  ${SCRIPTS},
  "dependencies": {
    "solid-js": "1.9.21"
  },
  "devDependencies": {
    "vite": "8.4.6",
    "vite-plugin-solid": "2.11.17"
  }
}
`,
    },
    {
      path: "vite.config.js",
      content: `import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  plugins: [solid()],
});
`,
    },
  ],
};
