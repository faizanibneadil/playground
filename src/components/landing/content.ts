/**
 * Site-wide copy, shown on "/" under About. Kept apart from the markup so the SEO
 * structured data (FAQPage, SoftwareApplication — see app/page.tsx) is
 * generated from exactly the text visitors see.
 */

export const SITE_NAME = "Code Playground";

/** Search-result snippet: the main keywords first, ~155 characters (Google
 * cuts longer descriptions). The landing page shows the full DESCRIPTION. */
export const META_DESCRIPTION =
  "Free online compiler and code playground for HTML, JavaScript, TypeScript, React, Next.js, Vue, Python, Django and SQL. Runs in your browser, no sign-up.";

export const DESCRIPTION =
  "A free online code playground and compiler for HTML, CSS, JavaScript, TypeScript, React, Next.js, Vue, Svelte, Node.js, Python, Django and SQL. Live preview, npm packages, a terminal, multi-file projects, a VS Code editor and lesson notes, all running in your browser — no sign-up, no install.";

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is Code Playground free?",
    a: "Yes. It is free to use with no sign-up and nothing to install — open a language and start coding.",
  },
  {
    q: "Does my code run on a server?",
    a: "No. Node.js, npm, Python and SQLite all run inside your own browser. Packages are downloaded from npm and PyPI. Your code stays in your browser; only the file you ask the AI Agent about is sent to Pollinations AI.",
  },
  {
    q: "Which languages are supported?",
    a: "JavaScript, TypeScript, Python 3 and SQL (SQLite), plus ready-made templates: HTML/CSS/JS pages, React (also with TypeScript or Tailwind CSS), Next.js, Vue, Svelte, SvelteKit, Solid and Astro; Express, NestJS, Bun, Flask, FastAPI and Django for servers; PostgreSQL and MongoDB queries for databases.",
  },
  {
    q: "Can I use npm packages?",
    a: "Yes. Type npm install and the package's name in the Terminal, for example npm install lodash, then import it in your code.",
  },
  {
    q: "Can my Python program read input?",
    a: "Yes — just like a terminal. When your program calls input(), it pauses and a cursor appears right after the prompt in the Terminal; type your answer, press Enter and the program carries on.",
  },
  {
    q: "Is my work saved?",
    a: "Your latest code is kept in this browser, one project per language or template, so it is still there after a refresh. Clearing the browser's data removes it.",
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
  "Next.js playground",
  "Tailwind CSS playground",
  "Vue playground",
  "Svelte playground",
  "Node.js online",
  "Python online compiler",
  "Django online",
  "Flask online",
  "SQL online",
  "PostgreSQL online",
  "SQLite online",
  "run code in browser",
  "live preview",
];
