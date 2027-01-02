import type { Monaco } from "@monaco-editor/react";
import type { languages } from "monaco-editor";
import type { Grammar, HighlighterCore } from "shiki/core";
import { type CodeLanguage, loadCodeLanguage } from "@/lib/highlighter";
import { monacoLanguageForPath } from "@/lib/languages";

/**
 * VS Code's own TextMate grammars and token colours in Monaco, in place of Monaco's
 * simpler ones. Tokens carry an index into a colour list, which is what VS Code does
 * too; Monaco's language services don't notice.
 */

/** Monaco's language ids and the grammar of each. */
const GRAMMARS: Record<string, CodeLanguage> = {
  css: "css",
  html: "html",
  ini: "toml",
  javascript: "javascript",
  json: "json",
  markdown: "markdown",
  python: "python",
  shell: "shellscript",
  sql: "sql",
  typescript: "typescript",
  xml: "xml",
  yaml: "yaml",
};

/** Files that share a Monaco language, and its services, but not its grammar. */
const BY_EXTENSION: Record<string, CodeLanguage> = {
  astro: "astro",
  svelte: "svelte",
  tsx: "tsx",
  vue: "vue",
};

type Stack = Parameters<Grammar["tokenizeLine2"]>[1];

/** As VS Code: a longer line (minified code) stays plain. */
const MAX_LINE_LENGTH = 20_000;
const LINE_TIME_LIMIT_MS = 500;

/** A token's metadata: language (8 bits), type, brackets, style, then the colours. */
const LANGUAGE_MASK = 0xff;
/** The default text colour (1) on the default background (2). */
const PLAIN = (1 << 15) | (2 << 24);

class State implements languages.IState {
  constructor(
    readonly grammar?: Grammar,
    readonly stack: Stack = null,
  ) {}
  clone() {
    return this;
  }
  equals(other: State) {
    return (
      other.grammar === this.grammar &&
      (other.stack === this.stack ||
        (!!this.stack && !!other.stack && this.stack.equals(other.stack)))
    );
  }
}
/** The first line, whose file decides the grammar. */
const START = new State();

const grammars = new Map<CodeLanguage, Grammar>();
const loading = new Set<CodeLanguage>();
let shiki: HighlighterCore | undefined;
let theme: "light-plus" | "dark-plus" = "dark-plus";
let activePath = () => "";

function grammarFor(monaco: Monaco, language: string) {
  const path = activePath();
  const ext = path.slice(path.lastIndexOf(".") + 1);
  const name =
    (monacoLanguageForPath(path) === language && BY_EXTENSION[ext]) || GRAMMARS[language];
  if (!grammars.has(name) && !loading.has(name)) {
    loading.add(name);
    loadCodeLanguage(name)
      .then((loaded) => {
        // Kept: loading another language may replace the highlighter's own copy, and
        // states only fit the copy they came from.
        grammars.set(name, loaded.getLanguage(name));
        if (!shiki) {
          shiki = loaded;
          applyColors(monaco, loaded);
        }
        register(monaco, language);
      })
      // Offline: the text stays plain, and the next file tries again.
      .catch(() => {})
      .finally(() => loading.delete(name));
  }
  return grammars.get(name);
}

/** The language inside a <script> or <style>, for comments and brackets.
 * shortcut: per line, so "<script>x</script>" on one line counts as HTML; the grammar
 * can say it per token once Shiki takes `embeddedLanguages`. */
function embedded(stack: Stack): string | undefined {
  const scopes =
    (
      stack as { contentNameScopesList?: { getScopeNames(): string[] } } | null
    )?.contentNameScopesList?.getScopeNames() ?? [];
  const kind = scopes.findLast((s) => /^source\.(js|tsx?|css)\b/.test(s))?.split(".")[1];
  if (!kind) return;
  return kind === "css" ? "css" : kind === "js" ? "javascript" : "typescript";
}

/** Registering again makes Monaco colour the open file anew. */
function register(monaco: Monaco, language: string) {
  const own = monaco.languages.getEncodedLanguageId(language);
  monaco.languages.setTokensProvider(language, {
    getInitialState: () => START,
    tokenizeEncoded(line: string, state: State) {
      const grammar = state.grammar ?? grammarFor(monaco, language);
      if (!grammar || !shiki || line.length > MAX_LINE_LENGTH)
        return { tokens: new Uint32Array([0, PLAIN | own]), endState: state };
      // The Theory notes use the same highlighter, in either theme.
      shiki.setTheme(theme);
      const { tokens, ruleStack } = grammar.tokenizeLine2(
        line,
        state.stack,
        LINE_TIME_LIMIT_MS,
      );
      const inner = language === "html" ? embedded(state.stack) : undefined;
      const id = inner ? monaco.languages.getEncodedLanguageId(inner) : own;
      for (let i = 1; i < tokens.length; i += 2)
        tokens[i] = (tokens[i] & ~LANGUAGE_MASK) | id;
      return { tokens, endState: new State(grammar, ruleStack) };
    },
  });
}

function applyColors(monaco: Monaco, highlighter: HighlighterCore) {
  monaco.languages.setColorMap(highlighter.setTheme(theme).colorMap);
}

/** `path`: the file in the editor. */
export function registerGrammars(monaco: Monaco, path: () => string) {
  activePath = path;
  const json = monaco.languages.json.jsonDefaults;
  // Its own tokens would replace ours once it has loaded.
  json.setModeConfiguration({ ...json.modeConfiguration, tokens: false });
  for (const language of Object.keys(GRAMMARS)) register(monaco, language);
}

export function setGrammarTheme(monaco: Monaco, mode: "dark" | "light") {
  const next = `${mode}-plus` as const;
  if (next === theme) return;
  theme = next;
  if (!shiki) return;
  applyColors(monaco, shiki);
  for (const language of Object.keys(GRAMMARS)) register(monaco, language);
  for (const editor of monaco.editor.getEditors()) {
    // Monaco colours in the background, which shows one frame of plain text.
    const model = editor.getModel() as {
      tokenization?: { forceTokenization?(line: number): void };
    } | null;
    const last = editor.getVisibleRanges().at(-1)?.endLineNumber;
    if (last) model?.tokenization?.forceTokenization?.(last);
  }
}
