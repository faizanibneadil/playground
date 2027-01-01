import type { LanguageDef, ProjectFile } from "../languages";

const APP_CSS = `body {
  font-family: system-ui, sans-serif;
  padding: 2rem;
  color: #1f2937;
}

h1 {
  color: #0891b2;
}

button {
  padding: 0.5rem 1rem;
  border: none;
  background: #0891b2;
  color: white;
  cursor: pointer;
}
`;

const VITE_CONFIG: ProjectFile = {
  path: "vite.config.js",
  content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`,
};

const indexHtml = (main: string): ProjectFile => ({
  path: "index.html",
  content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${main}"></script>
  </body>
</html>
`,
});

export const react: LanguageDef = {
  slug: "react",
  name: "React",
  icon: "React",
  monogram: "Re",
  color: "#61DAFB",
  group: "template",
  kind: "web",
  install: "npm install",
  run: "npm run dev",
  entry: "src/main.jsx",
  openFirst: "src/App.jsx",
  starter: [
    {
      path: "src/main.jsx",
      content: `import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";

createRoot(document.getElementById("root")).render(<App />);
`,
    },
    {
      path: "src/App.jsx",
      content: `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main>
      <h1>Hello, React</h1>
      <p>Edit src/App.jsx — the preview updates live.</p>
      <button onClick={() => setCount((c) => c + 1)}>Clicked {count} times</button>
    </main>
  );
}
`,
    },
    { path: "src/style.css", content: APP_CSS },
    indexHtml("src/main.jsx"),
    {
      path: "package.json",
      content: `{
  "name": "react-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --configLoader native",
    "build": "vite build --configLoader native"
  },
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "6.4.0",
    "vite": "8.4.6"
  }
}
`,
    },
    VITE_CONFIG,
  ],
};

export const reactTs: LanguageDef = {
  ...react,
  slug: "react-ts",
  name: "React + TypeScript",
  entry: "src/main.tsx",
  openFirst: "src/App.tsx",
  starter: [
    {
      path: "src/main.tsx",
      content: `import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./style.css";

createRoot(document.getElementById("root")!).render(<App />);
`,
    },
    {
      path: "src/App.tsx",
      content: `import { useState } from "react";

interface CounterProps {
  label: string;
}

function Counter({ label }: CounterProps) {
  const [count, setCount] = useState<number>(0);

  return (
    <button onClick={() => setCount((c) => c + 1)}>
      {label} {count} times
    </button>
  );
}

export default function App() {
  return (
    <main>
      <h1>Hello, React + TypeScript</h1>
      <p>Edit src/App.tsx — the preview updates live.</p>
      <Counter label="Clicked" />
    </main>
  );
}
`,
    },
    { path: "src/style.css", content: APP_CSS },
    { path: "src/vite-env.d.ts", content: `/// <reference types="vite/client" />\n` },
    indexHtml("src/main.tsx"),
    {
      path: "package.json",
      content: `{
  "name": "react-ts-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --configLoader native",
    "build": "vite build --configLoader native"
  },
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "6.4.0",
    "vite": "8.4.6"
  }
}
`,
    },
    VITE_CONFIG,
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
`,
    },
  ],
};

export const nextjs: LanguageDef = {
  slug: "nextjs",
  name: "Next.js",
  icon: "Nextdotjs",
  monogram: "N",
  color: "#000000",
  group: "template",
  kind: "web",
  install: "npm install",
  run: "npm run dev",
  entry: "app/page.tsx",
  starter: [
    {
      path: "app/page.tsx",
      content: `import Link from "next/link";
import Counter from "./counter";

export default function Home() {
  return (
    <main>
      <h1>Hello, Next.js</h1>
      <p>Edit app/page.tsx — the preview updates live.</p>
      <Counter />
      <p>
        <Link href="/about">About page</Link>
      </p>
    </main>
  );
}
`,
    },
    {
      path: "app/counter.tsx",
      content: `"use client";

import { useState } from "react";

export default function Counter() {
  const [count, setCount] = useState(0);

  return <button onClick={() => setCount((c) => c + 1)}>Clicked {count} times</button>;
}
`,
    },
    {
      path: "app/about/page.tsx",
      content: `import Link from "next/link";

export default function About() {
  return (
    <main>
      <h1>About</h1>
      <p>Each folder in app/ with a page.tsx is a route.</p>
      <Link href="/">Back home</Link>
    </main>
  );
}
`,
    },
    {
      path: "app/layout.tsx",
      content: `import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Next.js App" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
    },
    { path: "app/globals.css", content: APP_CSS.replaceAll("#0891b2", "#111827") },
    {
      path: "package.json",
      content: `{
  "name": "nextjs-app",
  "private": true,
  "scripts": {
    "dev": "next dev --webpack",
    "build": "next build --webpack"
  },
  "dependencies": {
    "next": "16.5.3",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@types/node": "^22.10.0",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "typescript": "5.9.3"
  }
}
`,
    },
    // Next.js writes this file at start; here from the beginning, it is no change.
    {
      path: "next-env.d.ts",
      content: `/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/dev/types/routes.d.ts";
import "./.next/dev/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
`,
    },
    {
      path: "next.config.mjs",
      content: `/** @type {import("next").NextConfig} */
const nextConfig = {
  // Both would write an AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The preview reaches the server from here.
  allowedDevOrigins: ["127.0.0.1"],
  // Keep webpack's cache in memory: writing it to disk freezes the server here.
  webpack(config) {
    config.cache = { type: "memory" };
    return config;
  },
};

export default nextConfig;
`,
    },
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
  "exclude": ["node_modules"]
}
`,
    },
  ],
};
