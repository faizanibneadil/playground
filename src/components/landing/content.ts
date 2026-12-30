/**
 * Site-wide copy, shown on "/" under About. Kept apart from the markup so the SEO
 * structured data (FAQPage, SoftwareApplication — see app/page.tsx) is
 * generated from exactly the text visitors see.
 */

export const SITE_NAME = "Code Playground";

/** Search-result snippet: the main keywords first, ~155 characters (Google
 * cuts longer descriptions). The landing page shows the full DESCRIPTION. */
export const META_DESCRIPTION =
  "Free online compiler and code playground for HTML, CSS, JavaScript, TypeScript, React, Python and SQL. Runs in your browser: no sign-up, no install.";

export const DESCRIPTION =
  "A free online code playground and compiler for HTML, CSS, JavaScript, TypeScript, React, Python and SQL. Live preview, real runtimes that run 100% in your browser, multi-file projects, a VS Code editor, lesson notes and shareable links — no sign-up, no install.";

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is Code Playground free?",
    a: "Yes. It is free to use with no sign-up and nothing to install — open a language and start coding.",
  },
  {
    q: "Does my code run on a server?",
    a: "No. Every language runs inside your own browser: Python on Pyodide, SQL on SQLite (both WebAssembly), JavaScript and TypeScript in a Web Worker and web pages in a sandboxed iframe. Your code is only sent anywhere when you choose to save or share it.",
  },
  {
    q: "Which languages are supported?",
    a: "HTML, CSS and JavaScript web projects, JavaScript, TypeScript, React (JSX/TSX), Python 3 and SQL (SQLite).",
  },
  {
    q: "Can I use npm packages?",
    a: 'Yes, in JavaScript, TypeScript and React projects. Import a package by name — for example import _ from "lodash" — and it is loaded from npm automatically.',
  },
  {
    q: "Can my Python program read input?",
    a: "Yes — just like a terminal. When your program calls input(), it pauses and a cursor appears right after the prompt in the Output panel; type your answer, press Enter and the program carries on.",
  },
  {
    q: "How do I share my code?",
    a: "Run your code once to create the project, press Save, then Share. You get a short link that opens a read-only copy of every file and your Theory notes.",
  },
];

export const KEYWORDS = [
  "online code playground",
  "online compiler",
  "code editor online",
  "HTML CSS JS playground",
  "JavaScript playground",
  "TypeScript playground",
  "React playground",
  "Python online compiler",
  "SQL online",
  "SQLite online",
  "run code in browser",
  "live preview",
  "share code",
];
