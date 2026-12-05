/**
 * Vite starter templates — the official `create-vite` templates, one per
 * framework and language. Each one runs as a real Vite dev server inside a
 * Wasmer sandbox in the browser (see src/lib/wasmer).
 *
 * - `slug` is the URL segment: /templates/<slug>, and the name of the
 *   create-vite template (`template-<slug>`) its files come from.
 * - The files themselves are generated at build time by
 *   scripts/prepare-templates.mjs into public/runtimes/templates/<slug>.json.
 */

export type TemplateLanguage = "JavaScript" | "TypeScript";

export interface TemplateDef {
  slug: string;
  /** Framework key, shared by its JavaScript and TypeScript templates. */
  framework: string;
  /** Framework name, e.g. "React". */
  name: string;
  language: TemplateLanguage;
  /** simple-icons key (without the `si` prefix). */
  icon: string;
  color: string;
  description: string;
  /** File shown first in the editor. */
  openFirst: string;
}

interface FrameworkDef {
  key: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  /** File opened first, per language. */
  openFirst: Record<TemplateLanguage, string>;
}

const FRAMEWORKS: FrameworkDef[] = [
  {
    key: "vanilla",
    name: "Vanilla",
    icon: "Vite",
    color: "#9135FF",
    description: "Plain HTML, CSS and modules — no framework, just Vite.",
    openFirst: { JavaScript: "src/main.js", TypeScript: "src/main.ts" },
  },
  {
    key: "react",
    name: "React",
    icon: "React",
    color: "#61DAFB",
    description: "React with Fast Refresh via @vitejs/plugin-react.",
    openFirst: { JavaScript: "src/App.jsx", TypeScript: "src/App.tsx" },
  },
  {
    key: "vue",
    name: "Vue",
    icon: "Vuedotjs",
    color: "#4FC08D",
    description: "Vue 3 single-file components via @vitejs/plugin-vue.",
    openFirst: { JavaScript: "src/App.vue", TypeScript: "src/App.vue" },
  },
  {
    key: "svelte",
    name: "Svelte",
    icon: "Svelte",
    color: "#FF3E00",
    description: "Svelte 5 components compiled by vite-plugin-svelte.",
    openFirst: { JavaScript: "src/App.svelte", TypeScript: "src/App.svelte" },
  },
  {
    key: "preact",
    name: "Preact",
    icon: "Preact",
    color: "#673AB8",
    description: "The 3 kB React alternative, set up with @preact/preset-vite.",
    openFirst: { JavaScript: "src/app.jsx", TypeScript: "src/app.tsx" },
  },
  {
    key: "solid",
    name: "Solid",
    icon: "Solid",
    color: "#2C4F7C",
    description: "Fine-grained reactive UI with SolidJS.",
    openFirst: { JavaScript: "src/App.jsx", TypeScript: "src/App.tsx" },
  },
  {
    key: "lit",
    name: "Lit",
    icon: "Lit",
    color: "#324FFF",
    description: "Standard web components built with Lit.",
    openFirst: { JavaScript: "src/my-element.js", TypeScript: "src/my-element.ts" },
  },
  {
    key: "qwik",
    name: "Qwik",
    icon: "Qwik",
    color: "#AC7EF4",
    description: "Resumable apps with Qwik's optimizer.",
    openFirst: { JavaScript: "src/app.jsx", TypeScript: "src/app.tsx" },
  },
];

export const TEMPLATES: TemplateDef[] = FRAMEWORKS.flatMap((fw) =>
  (["JavaScript", "TypeScript"] as const).map((language) => ({
    slug: language === "TypeScript" ? `${fw.key}-ts` : fw.key,
    framework: fw.key,
    name: fw.name,
    language,
    icon: fw.icon,
    color: fw.color,
    description: fw.description,
    openFirst: fw.openFirst[language],
  })),
);

/** Templates grouped by framework (JavaScript first), for listings. */
export const TEMPLATE_GROUPS = FRAMEWORKS.map((fw) => ({
  key: fw.key,
  name: fw.name,
  icon: fw.icon,
  color: fw.color,
  description: fw.description,
  templates: TEMPLATES.filter((t) => t.framework === fw.key),
}));

export function getTemplate(slug: string): TemplateDef | undefined {
  return TEMPLATES.find((t) => t.slug === slug);
}

/** A template's file: text, or base64 for binary assets (images). */
export type TemplateFileContent = string | { base64: string };

/** Shape of public/runtimes/templates/<slug>.json. */
export interface TemplateBundle {
  slug: string;
  files: Record<string, TemplateFileContent>;
}

/** Where the generated files of a template are served from. */
export const templateBundleUrl = (slug: string) => `/runtimes/templates/${slug}.json`;
