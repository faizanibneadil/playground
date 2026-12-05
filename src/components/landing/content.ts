/**
 * Copy for the landing page. Kept apart from the markup so the SEO
 * structured data (FAQPage, SoftwareApplication — see app/page.tsx) is
 * generated from exactly the text visitors see.
 */

export const SITE_NAME = "Code Playground";

export const TAGLINE = "Write, run and share code — right in your browser";

/** Search-result snippet: the main keywords first, ~155 characters (Google
 * cuts longer descriptions). The landing page shows the full DESCRIPTION. */
export const META_DESCRIPTION =
  "Free online compiler and code playground for HTML, CSS, JavaScript, TypeScript, React, Python and SQL. Runs in your browser: no sign-up, no install.";

export const DESCRIPTION =
  "A free online code playground and compiler for HTML, CSS, JavaScript, TypeScript, React, Python and SQL. Live preview, real runtimes that run 100% in your browser, multi-file projects, a VS Code editor, lesson notes and shareable links — no sign-up, no install.";

/** What each language's page gives you, in the order of LANGUAGES. */
export const LANGUAGE_BLURBS: Record<string, { runtime: string; blurb: string }> = {
  html: {
    runtime: "Live preview",
    blurb:
      "Multi-page sites with HTML, CSS and JavaScript. The preview refreshes as you type and console output shows up beside it.",
  },
  javascript: {
    runtime: "Web Worker",
    blurb:
      "Modern ES modules across several files, plus any npm package by name — console output streams into the Output panel.",
  },
  typescript: {
    runtime: "Web Worker",
    blurb:
      "Type-checked as you type with full IntelliSense, transpiled in the browser and run instantly. Types, generics and imports all work.",
  },
  react: {
    runtime: "Live preview",
    blurb:
      "JSX and TSX components with hooks, compiled on the fly. Import CSS, JSON and npm packages and see the app render live.",
  },
  python: {
    runtime: "Pyodide · WASM",
    blurb:
      "Real CPython compiled to WebAssembly. Interactive input() right in the output — just like a terminal — the standard library, and print() output that streams in.",
  },
  sql: {
    runtime: "SQLite · WASM",
    blurb:
      "A full SQLite database in your tab. Create tables, insert data and run queries — every result set comes back as a clean table.",
  },
};

export interface Feature {
  title: string;
  body: string;
  points: string[];
}

export const FEATURES: Feature[] = [
  {
    title: "Real runtimes, zero servers",
    body: "Your code never leaves your machine. Every language runs inside your browser tab, sandboxed and fast.",
    points: [
      "Python on Pyodide and SQL on SQLite, both compiled to WebAssembly",
      "JavaScript and TypeScript in an isolated Web Worker — Stop any runaway loop",
      "Web pages render in a locked-down sandboxed iframe",
    ],
  },
  {
    title: "Live preview with a console",
    body: "Web and React projects update while you type. Open the console and it slides in under the preview, so you can watch both at once.",
    points: [
      "Debounced live reload — or switch Live off and refresh by hand",
      "console.log, warnings and errors captured from the page",
      "Drag the divider to give the preview or the console more room",
    ],
  },
  {
    title: "The editor you already know",
    body: "Monaco — the engine behind VS Code — with the same font, shortcuts and smarts you use every day.",
    points: [
      "IntelliSense, error squiggles and type-checking for JS and TS",
      "One-click formatting (Shift + Alt + F), auto-close and rename HTML tags",
      "Alt + Z toggles word wrap; Ctrl/Cmd + Shift + “+” / “−” zooms the font",
    ],
  },
  {
    title: "Real multi-file projects",
    body: "Not just a single box of code. Build a proper project tree and import between files the way you would locally.",
    points: [
      "Create, rename, move and delete files and folders",
      "Relative imports, CSS and JSON imports resolve across the tree",
      "Bare imports like “lodash” load straight from npm",
    ],
  },
  {
    title: "Teach with Theory notes",
    body: "Pair code with a rich-text lesson. Perfect for tutorials, homework and interview prep.",
    points: [
      "Headings, lists, tables, quotes and highlighted code blocks",
      "Markdown-style shortcuts while you type",
      "Saved with the project and opened automatically for viewers",
    ],
  },
  {
    title: "Save and share in one click",
    body: "Run once to create a project, save as you go, and share a read-only link that anyone can open — and remix.",
    points: [
      "Short, shareable links that open the exact project",
      "Viewers get a safe read-only copy and can start their own",
      "Theory notes and every file travel with the link",
    ],
  },
  {
    title: "A workspace that fits you",
    body: "Every panel is a card you can resize, close and bring back — Files, Editor, Preview, Theory and (coming soon) AI Chat.",
    points: [
      "Widen a panel and the workspace scrolls instead of squeezing",
      "Shift + mouse wheel scrolls sideways between panels",
      "Your layout is remembered for next time",
    ],
  },
  {
    title: "Easy on the eyes",
    body: "Carefully tuned light and dark themes that follow your system — the editor theme switches with them.",
    points: [
      "One-click theme toggle in the top bar",
      "Matching editor and preview chrome",
      "Works on any modern desktop browser",
    ],
  },
];

export const STEPS = [
  {
    title: "Pick a language",
    body: "Choose a language from the cards below, or from the Languages rail on the left of the workspace. A ready-to-run starter project opens instantly.",
  },
  {
    title: "Write and run",
    body: "Edit in a VS Code-grade editor. Press Run — or Ctrl/Cmd + Enter — and see the result right next to your code.",
  },
  {
    title: "Save and share",
    body: "Save your project and copy a short link. Anyone can open it read-only and continue from your code.",
  },
];

export const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Ctrl/Cmd", "Enter"], action: "Run the code / refresh the preview" },
  { keys: ["Shift", "Alt", "F"], action: "Format the file" },
  { keys: ["Alt", "Z"], action: "Toggle word wrap" },
  { keys: ["Ctrl/Cmd", "Shift", "+"], action: "Bigger font (editor or Theory)" },
  { keys: ["Ctrl/Cmd", "Shift", "−"], action: "Smaller font (editor or Theory)" },
  { keys: ["Ctrl/Cmd", "0"], action: "Reset the font size" },
  { keys: ["Shift", "Wheel"], action: "Scroll the workspace sideways" },
];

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
