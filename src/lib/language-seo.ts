/**
 * Per-language copy for search engines and first-time visitors: the page's
 * H1, a short introduction and a few FAQs. Rendered on the server (see
 * components/playground/PlaygroundPage) so it is in the static HTML of
 * /<language>/, and reused for that page's JSON-LD.
 */

export interface LanguageSeo {
  /** The page's H1, e.g. "Python Online Compiler". */
  h1: string;
  /** Meta description for search results (at most ~155 characters). */
  description: string;
  intro: string;
  faq: { q: string; a: string }[];
}

const RUNS_LOCALLY =
  "No. It runs entirely in your browser, so nothing is installed and your code isn't sent to a server.";

export const LANGUAGE_SEO: Record<string, LanguageSeo> = {
  html: {
    h1: "HTML, CSS & JavaScript Online Editor",
    description:
      "Free online HTML, CSS and JavaScript editor with a live preview. Build multi-page sites in your browser — no sign-up, no install.",
    intro:
      "Build web pages online with HTML, CSS and JavaScript and see a live preview as you type. Projects can have several pages, stylesheets and scripts, and console output appears right below the preview.",
    faq: [
      {
        q: "Can I build a site with several pages?",
        a: 'Yes. Add more .html files, link them with <a href="about.html"> and the links work inside the preview; you can also pick the page to preview from the menu.',
      },
      {
        q: "Where do console.log messages appear?",
        a: "In the Console section under the preview, together with any errors from your page.",
      },
      { q: "Does my page run on a server?", a: RUNS_LOCALLY },
    ],
  },
  javascript: {
    h1: "JavaScript Online Compiler",
    description:
      "Free online JavaScript compiler. Run modern JS with ES modules and npm packages right in your browser — no sign-up, no install.",
    intro:
      "Write and run JavaScript online. Modern ES modules work across several files, any npm package can be imported by name, and console output, timers and errors show up in the Terminal like in Node.js.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: 'Yes. Import a package by name, for example import _ from "lodash", and it is downloaded from npm automatically.',
      },
      {
        q: "Do setTimeout and fetch work?",
        a: "Yes. The program keeps running until its timers and requests finish, up to a 15-second time limit; Stop ends it at any time.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  typescript: {
    h1: "TypeScript Online Compiler",
    description:
      "Free online TypeScript compiler with type checking and IntelliSense. Write and run TS in your browser — no sign-up, no install.",
    intro:
      "Write TypeScript online with type checking and IntelliSense as you type, then run it instantly. Interfaces, generics, enums and imports between files all work, and runtime errors point to your .ts file and line.",
    faq: [
      {
        q: "Are type errors checked?",
        a: "Yes. The editor underlines type errors as you type, with the same messages as the TypeScript compiler.",
      },
      {
        q: "Can I import npm packages?",
        a: "Yes. Import a package by name and it is loaded from npm automatically.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  react: {
    h1: "React Online Playground",
    description:
      "Free online React playground. Write JSX or TSX components with hooks and npm packages and see them render live in your browser.",
    intro:
      "Build React components online with JSX or TSX and hooks, and watch the app render live as you type. Import CSS, JSON and npm packages, split your app into several files and debug with the built-in console.",
    faq: [
      {
        q: "Which React version is used?",
        a: "React 19 with react-dom/client and the automatic JSX runtime, so you don't need to import React in every file.",
      },
      {
        q: "Can I use npm packages with React?",
        a: "Yes. Import any package by name, for example date-fns or canvas-confetti, and it is loaded from npm.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  "react-ts": {
    h1: "React TypeScript Online Playground",
    description:
      "Free online React and TypeScript playground. A real Vite project with npm and hot reload, running in your browser.",
    intro:
      "Build React components in TypeScript online. It is a real Vite project: edits show up at once, and you can install npm packages from the Terminal.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  nextjs: {
    h1: "Next.js Online Playground",
    description:
      "Free online Next.js playground. Run the real Next.js development server with the App Router in your browser.",
    intro:
      "Try Next.js online with the App Router. The real development server runs in your browser, so the first page takes a while to compile.",
    faq: [
      {
        q: "Why is the first page slow?",
        a: "Next.js compiles the page inside your browser instead of on a fast native compiler, so the first load takes longer than on your computer.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  python: {
    h1: "Python Online Compiler",
    description:
      "Free online Python compiler. Run Python 3 in your browser with input(), numpy and pandas — no sign-up, no install.",
    intro:
      "Run Python 3 online, right in your browser. It is real CPython compiled to WebAssembly, with the standard library, interactive input(), several files per project and popular packages such as numpy and pandas installed when you import them.",
    faq: [
      {
        q: "Can my program read input with input()?",
        a: "Yes. The program pauses and a cursor appears after the prompt in the Terminal; type your answer and press Enter.",
      },
      {
        q: "Can I use numpy or pandas?",
        a: "Yes. Import them and they are downloaded automatically the first time.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  sql: {
    h1: "SQL Online Compiler (SQLite)",
    description:
      "Free online SQL compiler with SQLite. Create tables and run queries in your browser and see results as tables — no sign-up.",
    intro:
      "Practise SQL online with a full SQLite database in your browser. Create tables, insert rows and run queries — every result set is shown as a clean table. Each run starts with an empty database.",
    faq: [
      {
        q: "Which SQL dialect is used?",
        a: "SQLite 3, including common table expressions, window functions, JSON functions and PRAGMA statements.",
      },
      {
        q: "Is my data kept between runs?",
        a: "No. Every run starts with a fresh, empty database, so put your CREATE TABLE and INSERT statements in the file before your queries.",
      },
      { q: "Does my SQL run on a server?", a: RUNS_LOCALLY },
    ],
  },
};
