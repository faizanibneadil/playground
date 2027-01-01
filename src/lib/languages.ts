import { mongodb, postgresql } from "./templates/databases";
import { astro, sveltekit } from "./templates/fullstack";
import { django, fastapi, flask } from "./templates/python";
import { nextjs, react, reactTs } from "./templates/react";
import { bun, express, nestjs } from "./templates/servers";
import { solid, svelte, tailwind, vue } from "./templates/vite";

/**
 * Every language and template of the playground, in one place. All of them run
 * on Vivari (a Node.js and Python environment inside the browser tab).
 *
 * `slug` is the URL segment: playground.devslix.com/<slug>
 */

export interface ProjectFile {
  path: string;
  content: string;
}

export interface LanguageDef {
  slug: string;
  name: string;
  /** simple-icons key (without the `si` prefix) — or a monogram fallback. */
  icon: string;
  monogram: string;
  color: string;
  /** Which list of the picker it is in. */
  group: "language" | "template";
  /** web: a server whose page shows in Preview (with Console). program: runs in the Terminal only. */
  kind: "web" | "program";
  /** Fetches dependencies; run before `run` when node_modules is missing. Absent = nothing to install. */
  install?: string;
  /** The command Run types into the terminal, e.g. "npm run dev" or "python main.py". */
  run: string;
  /** The project's main file. */
  entry: string;
  /** File shown first in the editor, when it isn't the entry (React's
   * starter tells you to edit src/App.jsx, not the bootstrapping main.jsx). */
  openFirst?: string;
  starter: ProjectFile[];
}

const HTML_STARTER: ProjectFile[] = [
  {
    path: "index.html",
    content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Preview</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>Hello, Playground</h1>
    <p>Edit the files on the left. The preview updates live.</p>
    <button id="btn">Click me</button>

    <script src="script.js"></script>
  </body>
</html>
`,
  },
  {
    path: "style.css",
    content: `body {
  font-family: system-ui, sans-serif;
  padding: 2rem;
  color: #1f2937;
}

h1 {
  color: #ea580c;
}

button {
  padding: 0.5rem 1rem;
  border: none;
  background: #ea580c;
  color: white;
  cursor: pointer;
  font-size: 0.9rem;
}

button:hover {
  background: #c2410c;
}
`,
  },
  {
    path: "script.js",
    content: `let count = 0;

const btn = document.getElementById("btn");
if (btn) {
  btn.addEventListener("click", function () {
    count++;
    console.log("Clicked", count, "time(s)");
    btn.textContent = "Clicked " + count + "x";
  });
}
`,
  },
];

export const LANGUAGES: LanguageDef[] = [
  {
    slug: "javascript",
    name: "JavaScript",
    icon: "Javascript",
    monogram: "JS",
    color: "#F7DF1E",
    group: "language",
    kind: "program",
    run: "node main.js",
    entry: "main.js",
    starter: [
      {
        path: "main.js",
        content: `import { greet } from "./utils.js";

console.log(greet("Playground"));

const squares = [1, 2, 3, 4, 5].map((n) => n * n);
console.log("Squares:", squares);
`,
      },
      {
        path: "utils.js",
        content: `export function greet(name) {
  return \`Hello, \${name}!\`;
}
`,
      },
      {
        path: "package.json",
        content: `{
  "name": "javascript-project",
  "private": true,
  "type": "module"
}
`,
      },
    ],
  },
  {
    slug: "typescript",
    name: "TypeScript",
    icon: "Typescript",
    monogram: "TS",
    color: "#3178C6",
    group: "language",
    kind: "program",
    run: "node main.ts",
    entry: "main.ts",
    starter: [
      {
        path: "main.ts",
        content: `interface User {
  name: string;
  age: number;
}

const users: User[] = [
  { name: "Ayesha", age: 24 },
  { name: "Bilal", age: 31 },
];

function describe(user: User): string {
  return \`\${user.name} is \${user.age} years old\`;
}

users.forEach((u) => console.log(describe(u)));
`,
      },
      {
        path: "package.json",
        content: `{
  "name": "typescript-project",
  "private": true,
  "type": "module"
}
`,
      },
    ],
  },
  {
    slug: "python",
    name: "Python",
    icon: "Python",
    monogram: "Py",
    color: "#3776AB",
    group: "language",
    kind: "program",
    run: "python main.py",
    entry: "main.py",
    starter: [
      {
        path: "main.py",
        content: `from helpers import fibonacci

name = input("What's your name? ")
print(f"Hello, {name}!")

print("First 10 Fibonacci numbers:", fibonacci(10))
`,
      },
      {
        path: "helpers.py",
        content: `def fibonacci(n):
    seq = [0, 1]
    while len(seq) < n:
        seq.append(seq[-1] + seq[-2])
    return seq[:n]
`,
      },
    ],
  },
  {
    slug: "sql",
    name: "SQL (SQLite)",
    icon: "Sqlite",
    monogram: "SQL",
    color: "#003B57",
    group: "language",
    kind: "program",
    run: "sqlite main.sql",
    entry: "main.sql",
    starter: [
      {
        path: "main.sql",
        content: `CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT,
  salary INTEGER
);

INSERT INTO employees (name, department, salary) VALUES
  ('Ayesha', 'Engineering', 120000),
  ('Bilal', 'Design', 90000),
  ('Sara', 'Engineering', 135000),
  ('Usman', 'Marketing', 80000);

SELECT department, COUNT(*) AS people, AVG(salary) AS avg_salary
FROM employees
GROUP BY department
ORDER BY avg_salary DESC;
`,
      },
    ],
  },
  {
    slug: "html",
    name: "HTML / CSS / JS",
    icon: "Html5",
    monogram: "HT",
    color: "#E34F26",
    group: "template",
    kind: "web",
    run: "serve",
    entry: "index.html",
    starter: HTML_STARTER,
  },
  react,
  reactTs,
  tailwind,
  nextjs,
  vue,
  svelte,
  sveltekit,
  solid,
  astro,
  express,
  nestjs,
  bun,
  flask,
  fastapi,
  django,
  postgresql,
  mongodb,
];

export const DEFAULT_LANGUAGE = "html";

const BY_SLUG = new Map(LANGUAGES.map((l) => [l.slug, l]));

export function getLanguage(slug: string | null | undefined): LanguageDef {
  return BY_SLUG.get(slug ?? "") ?? (BY_SLUG.get(DEFAULT_LANGUAGE) as LanguageDef);
}

export function isLanguageSlug(slug: string): boolean {
  return BY_SLUG.has(slug);
}

/** Monaco language id for a file, from its extension. */
export function monacoLanguageForPath(path: string): string {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const map: Record<string, string> = {
    html: "html",
    htm: "html",
    css: "css",
    js: "javascript",
    mjs: "javascript",
    jsx: "javascript",
    cjs: "javascript",
    ts: "typescript",
    mts: "typescript",
    tsx: "typescript",
    vue: "html",
    svelte: "html",
    astro: "html",
    json: "json",
    md: "markdown",
    py: "python",
    sql: "sql",
    sh: "shell",
    toml: "ini",
    xml: "xml",
    yml: "yaml",
    yaml: "yaml",
  };
  return map[ext] ?? "plaintext";
}

/** Language whose files a path most likely belongs to — used for file icons. */
export function iconForPath(path: string): {
  icon: string;
  monogram: string;
  color: string;
} {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const map: Record<string, { icon: string; monogram: string; color: string }> = {
    html: { icon: "Html5", monogram: "<>", color: "#E34F26" },
    css: { icon: "Css", monogram: "#", color: "#663399" },
    js: { icon: "Javascript", monogram: "JS", color: "#F7DF1E" },
    cjs: { icon: "Javascript", monogram: "JS", color: "#F7DF1E" },
    mjs: { icon: "Javascript", monogram: "JS", color: "#F7DF1E" },
    jsx: { icon: "React", monogram: "Re", color: "#61DAFB" },
    tsx: { icon: "React", monogram: "Re", color: "#61DAFB" },
    ts: { icon: "Typescript", monogram: "TS", color: "#3178C6" },
    json: { icon: "", monogram: "{}", color: "#CB8E2F" },
    md: { icon: "", monogram: "M", color: "#6B7280" },
    vue: { icon: "Vuedotjs", monogram: "V", color: "#4FC08D" },
    svelte: { icon: "Svelte", monogram: "S", color: "#FF3E00" },
    astro: { icon: "Astro", monogram: "A", color: "#BC52EE" },
  };
  if (map[ext]) return map[ext];
  const lang = LANGUAGES.find((l) => l.entry.endsWith(`.${ext}`));
  if (lang) return { icon: lang.icon, monogram: lang.monogram, color: lang.color };
  return { icon: "", monogram: ext.slice(0, 2).toUpperCase() || "F", color: "#6B7280" };
}
