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
      "Write and run JavaScript online. Modern ES modules work across several files, npm packages install from the Terminal, and console output, timers and errors show up in the Terminal like in Node.js.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, for example npm install lodash, then import it.",
      },
      {
        q: "Do setTimeout and fetch work?",
        a: "Yes. The program keeps running until its timers and requests finish; Stop ends it at any time.",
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
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  react: {
    h1: "React Online Playground",
    description:
      "Free online React playground. Write JSX components with hooks and npm packages and see them render live in your browser.",
    intro:
      "Build React components online with JSX and hooks, and watch the app render live as you type. It is a real Vite project: import CSS, install npm packages, split your app into several files and debug with the built-in console.",
    faq: [
      {
        q: "Which React version is used?",
        a: "React 19 with react-dom/client and the automatic JSX runtime, so you don't need to import React in every file.",
      },
      {
        q: "Can I use npm packages with React?",
        a: "Yes. Type npm install and the package name in the Terminal, for example npm install date-fns, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  "react-ts": {
    h1: "React TypeScript Online Playground",
    description:
      "Free online React and TypeScript playground. A real Vite project with npm and hot reload, running in your browser.",
    intro:
      "Build React components in TypeScript online. It is a real Vite project: edits show up at once without losing the page's state, and you can install npm packages from the Terminal.",
    faq: [
      {
        q: "Which React version is used?",
        a: "React 19, with a tsconfig.json and the React types already set up.",
      },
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
      "Try Next.js online with the App Router. The real development server runs in your browser, with layouts, pages and hot reload. The first page takes a while to compile; edits after that are quick.",
    faq: [
      {
        q: "Why is the first page slow?",
        a: "Next.js compiles the page inside your browser instead of on a fast native compiler, so the first load takes longer than on your computer.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  tailwind: {
    h1: "Tailwind CSS + React Online Playground",
    description:
      "Free online Tailwind CSS playground with React. Write utility classes and see the page update live in your browser.",
    intro:
      "Try Tailwind CSS online with React. It is a real Vite project with the Tailwind plugin, so any utility class works and edits show up at once.",
    faq: [
      {
        q: "Which Tailwind version is used?",
        a: "Tailwind CSS 4, set up through its Vite plugin.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  vue: {
    h1: "Vue Online Playground",
    description:
      "Free online Vue 3 playground. Write single-file components and see them update live in your browser — no install.",
    intro:
      "Build Vue 3 components online with single-file .vue components and script setup. It is a real Vite project, so edits show up at once.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  svelte: {
    h1: "Svelte Online Playground",
    description:
      "Free online Svelte 5 playground. Write components with runes and see them update live in your browser — no install.",
    intro:
      "Build Svelte 5 components online with runes. It is a real Vite project, so edits show up at once.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  sveltekit: {
    h1: "SvelteKit Online Playground",
    description:
      "Free online SvelteKit playground. Run the real development server with pages and load functions in your browser.",
    intro:
      "Try SvelteKit online. The real development server runs in your browser, with file-based routes, server load functions and live updates.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  solid: {
    h1: "SolidJS Online Playground",
    description:
      "Free online SolidJS playground. Write components with signals and see them update live in your browser — no install.",
    intro:
      "Build SolidJS components online with signals and JSX. It is a real Vite project, so edits show up at once.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  astro: {
    h1: "Astro Online Playground",
    description:
      "Free online Astro playground. Build pages with layouts and components and see them live in your browser.",
    intro:
      "Try Astro online. The real development server runs in your browser, so the first page takes a while to compile and edits after that are quick.",
    faq: [
      {
        q: "Can I use npm packages?",
        a: "Yes. Type npm install and the package name in the Terminal, then import it.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  express: {
    h1: "Express.js Online Playground",
    description:
      "Free online Express playground. Write a Node.js server with routes and JSON APIs and open it in your browser.",
    intro:
      "Write an Express server online and open its pages and JSON routes in the preview. The server restarts when you change the code.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "The server restarts when you change the code, and the preview reloads by itself.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  nestjs: {
    h1: "NestJS Online Playground",
    description:
      "Free online NestJS playground. Write controllers, services and modules in TypeScript and call them in your browser.",
    intro:
      "Try NestJS online with controllers, services and modules in TypeScript. The server compiles and runs in your browser.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "The server restarts when you change the code, and the preview reloads by itself.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  bun: {
    h1: "Bun Online Playground",
    description:
      "Free online Bun playground. Write a TypeScript server with Bun's APIs and open it in your browser.",
    intro:
      "Write a server in TypeScript with Bun.serve and bun:sqlite, and open it in the preview. Bun's APIs are provided by a compatible environment in your browser, not by the native Bun program.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "The server restarts when you change the code, and the preview reloads by itself.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  flask: {
    h1: "Flask Online Playground",
    description:
      "Free online Flask playground. Write Python routes, forms and JSON APIs and open the app in your browser.",
    intro:
      "Write a Flask app online in Python, with routes, forms and JSON, and open it in the preview.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "Code edits restart the app; refresh the preview to see them.",
      },
      {
        q: "What if I use a templates folder?",
        a: "It works, but after changing an .html template press Ctrl+C in the Terminal and then Run.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  fastapi: {
    h1: "FastAPI Online Playground",
    description:
      "Free online FastAPI playground. Write typed Python APIs and try them in your browser — no install.",
    intro:
      "Write a FastAPI app online in Python, with typed models and JSON routes, and open it in the preview.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "Code edits restart the app; refresh the preview to see them.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  django: {
    h1: "Django Online Playground",
    description:
      "Free online Django playground. Write models, views and URLs in Python and open the app in your browser.",
    intro:
      "Write a Django app online with models, views and a SQLite database, and open it in the preview.",
    faq: [
      {
        q: "How do I see my changes?",
        a: "Changes to views show up after you refresh the preview. After changing a model, press Ctrl+C in the Terminal and then Run: that creates the migration and updates the database.",
      },
      {
        q: "Can I use manage.py?",
        a: "Yes. Type pip install -r requirements.txt in the Terminal once, then commands such as python manage.py makemigrations work. Run starts the app, so runserver isn't needed.",
      },
      { q: "Does my app run on a server?", a: RUNS_LOCALLY },
    ],
  },
  postgresql: {
    h1: "PostgreSQL Online Playground",
    description:
      "Free online PostgreSQL playground. Write queries and run them on a real Postgres in your browser — no sign-up.",
    intro:
      "Practise PostgreSQL online. It is real Postgres compiled to WebAssembly (PGlite): write queries in main.sql and the results show up as tables in the Terminal.",
    faq: [
      {
        q: "Is my data kept between runs?",
        a: "No. Every run starts with an empty database, so keep your CREATE TABLE and INSERT statements in main.sql.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  mongodb: {
    h1: "MongoDB Queries Online Playground",
    description:
      "Free online playground for MongoDB queries. Practise find, filters and aggregation pipelines in your browser.",
    intro:
      "Practise MongoDB's query language online: filters, projections and aggregation pipelines on JavaScript arrays.",
    faq: [
      {
        q: "Is this a real MongoDB server?",
        a: "No. The queries run with mingo, a library that follows MongoDB's query syntax. Use it to learn queries, not to store data.",
      },
      { q: "Does my code run on a server?", a: RUNS_LOCALLY },
    ],
  },
  python: {
    h1: "Python Online Compiler",
    description:
      "Free online Python compiler. Run Python 3 in your browser with input(), SQLite and pip — no sign-up, no install.",
    intro:
      "Run Python 3 online, right in your browser. It is real CPython compiled to WebAssembly, with the standard library, interactive input(), several files per project, SQLite and packages installed with pip.",
    faq: [
      {
        q: "Can my program read input with input()?",
        a: "Yes. The program pauses and a cursor appears after the prompt in the Terminal; type your answer and press Enter.",
      },
      {
        q: "Can I install packages with pip?",
        a: "Yes. Type pip install and the package name in the Terminal. Packages written in Python work; those with native code need a WebAssembly build.",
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
