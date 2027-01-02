import type * as React from "react";
import {
  createHighlighterCore,
  type GrammarState,
  type HighlighterCore,
  type ThemeRegistrationAny,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

// The playground's languages. Each one loads the first time it is used.
const languages = {
  astro: () => import("shiki/langs/astro.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  svelte: () => import("shiki/langs/svelte.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  vue: () => import("shiki/langs/vue.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
};

export type CodeLanguage = keyof typeof languages;

const aliases: Record<string, keyof typeof languages> = {
  js: "javascript",
  py: "python",
  ts: "typescript",
};

let highlighter: Promise<HighlighterCore> | undefined;

// Light+ and Dark+ with the text colour that Light Modern and Dark Modern give them.
async function modern(
  theme: Promise<{ default: ThemeRegistrationAny }>,
  foreground: string,
) {
  const { default: plus } = await theme;
  return { ...plus, colors: { ...plus.colors, "editor.foreground": foreground } };
}

function getHighlighter() {
  highlighter ??= createHighlighterCore({
    themes: [
      modern(import("shiki/themes/light-plus.mjs"), "#3b3b3b"),
      modern(import("shiki/themes/dark-plus.mjs"), "#cccccc"),
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });

  return highlighter;
}

function getLanguage(language: string) {
  const name = language.toLowerCase();

  if (name === "ansi") {
    return name;
  }

  if (name in languages) {
    return name as keyof typeof languages;
  }

  return aliases[name] ?? null;
}

// Returns the highlighter with this language in it.
export async function loadCodeLanguage(language: CodeLanguage) {
  const shiki = await getHighlighter();

  if (!shiki.getLoadedLanguages().includes(language)) {
    await shiki.loadLanguage(languages[language]);
  }

  return shiki;
}

// Loads a language and returns a highlighter for it, or null for a language
// that is not listed.
export async function loadHighlighter(language: string) {
  const lang = getLanguage(language);

  if (!lang) {
    return null;
  }

  const shiki = await (lang === "ansi" ? getHighlighter() : loadCodeLanguage(lang));

  return {
    // Returns one React node per line, and the grammar state after the last
    // line. Pass that state back to continue where the code left off.
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) =>
        shiki.codeToTokens(text, {
          lang,
          themes: { light: "light-plus", dark: "dark-plus" },
          defaultColor: false,
          grammarState: state,
        }).tokens;

      // ANSI has no grammar state, so each line is tokenized on its own and
      // gets the same colors whether it arrives in one piece or streams.
      const tokens =
        lang === "ansi"
          ? code.split("\n").flatMap((line) => tokenize(line))
          : tokenize(code);

      return {
        lines: tokens.map((line) =>
          line.map((token, index) => (
            <span
              key={index}
              style={token.htmlStyle as React.CSSProperties}
              className="text-(--shiki-light) dark:text-(--shiki-dark)"
            >
              {token.content}
            </span>
          )),
        ),
        state: shiki.getLastGrammarState(tokens),
      };
    },
  };
}

// Returns one React node per line, or null for a language that is not listed.
export async function highlightCode(code: string, language: string) {
  const highlighter = await loadHighlighter(language);

  return highlighter ? highlighter.highlight(code).lines : null;
}
