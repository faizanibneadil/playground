/**
 * Every language the playground supports, in one place.
 *
 * - `slug` is the URL segment: playground.devslix.com/<slug>
 * - `runtime` decides how "Run" works (see src/lib/runtimes):
 *     web     → multi-file HTML/CSS/JS rendered in a sandboxed iframe
 *     react   → JSX/TSX transpiled in the browser, rendered in an iframe
 *     script  → JS/TS executed in a sandboxed iframe, console → Output
 *     python  → Pyodide (CPython compiled to WASM) in a Web Worker
 *     sql     → SQLite (sql.js, WASM) in the browser
 *     remote  → needs a code-execution server (NEXT_PUBLIC_RUNNER_URL)
 */

export type RuntimeKind = "web" | "react" | "script" | "python" | "sql" | "remote";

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
  runtime: RuntimeKind;
  /** File that "Run" starts from. */
  entry: string;
  /** Language id the remote runner understands. */
  runnerId?: string;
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
    slug: "html",
    name: "HTML / CSS / JS",
    icon: "Html5",
    monogram: "HT",
    color: "#E34F26",
    runtime: "web",
    entry: "index.html",
    starter: HTML_STARTER,
  },
  {
    slug: "javascript",
    name: "JavaScript",
    icon: "Javascript",
    monogram: "JS",
    color: "#F7DF1E",
    runtime: "script",
    entry: "main.js",
    runnerId: "javascript",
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
    ],
  },
  {
    slug: "typescript",
    name: "TypeScript",
    icon: "Typescript",
    monogram: "TS",
    color: "#3178C6",
    runtime: "script",
    entry: "main.ts",
    runnerId: "typescript",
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
    ],
  },
  {
    slug: "react",
    name: "React",
    icon: "React",
    monogram: "Re",
    color: "#61DAFB",
    runtime: "react",
    entry: "src/main.jsx",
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
      {
        path: "src/style.css",
        content: `body {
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
    runtime: "python",
    entry: "main.py",
    runnerId: "python",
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
    runtime: "sql",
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
  remote(
    "java",
    "Java",
    "Openjdk",
    "Jv",
    "#E76F00",
    "Main.java",
    `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}
`,
  ),
  remote(
    "c",
    "C",
    "C",
    "C",
    "#A8B9CC",
    "main.c",
    `#include <stdio.h>

int main(void) {
    printf("Hello, World!\\n");
    return 0;
}
`,
  ),
  remote(
    "cpp",
    "C++",
    "Cplusplus",
    "C++",
    "#00599C",
    "main.cpp",
    `#include <iostream>

int main() {
    std::cout << "Hello, World!" << std::endl;
    return 0;
}
`,
  ),
  remote(
    "csharp",
    "C#",
    "Dotnet",
    "C#",
    "#512BD4",
    "Program.cs",
    `using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello, World!");
    }
}
`,
  ),
  remote(
    "go",
    "Go",
    "Go",
    "Go",
    "#00ADD8",
    "main.go",
    `package main

import "fmt"

func main() {
	fmt.Println("Hello, World!")
}
`,
  ),
  remote(
    "rust",
    "Rust",
    "Rust",
    "Rs",
    "#DEA584",
    "main.rs",
    `fn main() {
    println!("Hello, World!");
}
`,
  ),
  remote(
    "php",
    "PHP",
    "Php",
    "PHP",
    "#777BB4",
    "index.php",
    `<?php
echo "Hello, World!\\n";
`,
  ),
  remote(
    "ruby",
    "Ruby",
    "Ruby",
    "Rb",
    "#CC342D",
    "main.rb",
    `puts "Hello, World!"
`,
  ),
  remote(
    "kotlin",
    "Kotlin",
    "Kotlin",
    "Kt",
    "#7F52FF",
    "Main.kt",
    `fun main() {
    println("Hello, World!")
}
`,
  ),
  remote(
    "swift",
    "Swift",
    "Swift",
    "Sw",
    "#F05138",
    "main.swift",
    `print("Hello, World!")
`,
  ),
  remote(
    "bash",
    "Bash",
    "Gnubash",
    "sh",
    "#4EAA25",
    "main.sh",
    `echo "Hello, World!"
`,
  ),
  remote(
    "dart",
    "Dart",
    "Dart",
    "Dt",
    "#0175C2",
    "main.dart",
    `void main() {
  print('Hello, World!');
}
`,
  ),
];

function remote(
  slug: string,
  name: string,
  icon: string,
  monogram: string,
  color: string,
  entry: string,
  content: string,
): LanguageDef {
  return {
    slug,
    name,
    icon,
    monogram,
    color,
    runtime: "remote",
    entry,
    runnerId: slug,
    starter: [{ path: entry, content }],
  };
}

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
    ts: "typescript",
    tsx: "typescript",
    json: "json",
    md: "markdown",
    py: "python",
    sql: "sql",
    java: "java",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    hpp: "cpp",
    cs: "csharp",
    go: "go",
    rs: "rust",
    php: "php",
    rb: "ruby",
    kt: "kotlin",
    swift: "swift",
    sh: "shell",
    dart: "dart",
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
    mjs: { icon: "Javascript", monogram: "JS", color: "#F7DF1E" },
    jsx: { icon: "React", monogram: "Re", color: "#61DAFB" },
    tsx: { icon: "React", monogram: "Re", color: "#61DAFB" },
    ts: { icon: "Typescript", monogram: "TS", color: "#3178C6" },
    json: { icon: "", monogram: "{}", color: "#CB8E2F" },
    md: { icon: "", monogram: "M", color: "#6B7280" },
  };
  if (map[ext]) return map[ext];
  const lang = LANGUAGES.find((l) => l.entry.endsWith(`.${ext}`));
  if (lang) return { icon: lang.icon, monogram: lang.monogram, color: lang.color };
  return { icon: "", monogram: ext.slice(0, 2).toUpperCase() || "F", color: "#6B7280" };
}
