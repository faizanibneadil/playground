import prettierBabel from "prettier/plugins/babel";
import prettierEstree from "prettier/plugins/estree";
import prettierHtml from "prettier/plugins/html";
import prettierMarkdown from "prettier/plugins/markdown";
import prettierPostcss from "prettier/plugins/postcss";
import prettierTypescript from "prettier/plugins/typescript";
import prettierYaml from "prettier/plugins/yaml";
import * as prettier from "prettier/standalone";

/** Prettier parser for a file, or null when Prettier can't format it. */
export function prettierParserFor(path: string): string | null {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const map: Record<string, string> = {
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    less: "less",
    js: "babel",
    mjs: "babel",
    jsx: "babel",
    ts: "typescript",
    tsx: "typescript",
    json: "json",
    md: "markdown",
    yml: "yaml",
    yaml: "yaml",
  };
  return map[ext] ?? null;
}

/**
 * Formats a file with Prettier (fully in the browser via the standalone
 * build). Throws for unsupported files or invalid syntax.
 */
export async function formatCode(code: string, path: string): Promise<string> {
  const parser = prettierParserFor(path);
  if (!parser) throw new Error(`No formatter for ${path}`);
  return prettier.format(code, {
    parser,
    plugins: [
      prettierHtml,
      prettierPostcss,
      prettierBabel,
      prettierEstree,
      prettierTypescript,
      prettierMarkdown,
      prettierYaml,
    ],
    tabWidth: 2,
    useTabs: false,
    semi: true,
    singleQuote: false,
    trailingComma: "es5",
    printWidth: 80,
  });
}
