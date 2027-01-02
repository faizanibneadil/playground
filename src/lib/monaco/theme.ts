import type { Monaco } from "@monaco-editor/react";

/** Resolves a CSS custom property (oklch, lab, hex, whatever) to a
 * Monaco-safe "#rrggbb" or "#rrggbbaa" string. getComputedStyle() — and
 * even a canvas `fillStyle` round-trip — can still hand back a
 * lab()/oklch() string on wide-gamut colors in newer Chrome, and Monaco's
 * theme parser only understands hex. Actually *painting* the color
 * onto a 1x1 canvas and reading the raw pixel bytes back via
 * getImageData() always yields plain, clamped 0-255 sRGB numbers,
 * regardless of the source color space. */
export function resolveCssVar(name: string): string {
  if (typeof document === "undefined") return "#1e1e1e";

  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  document.body.appendChild(probe);
  const raw = getComputedStyle(probe).color;
  document.body.removeChild(probe);

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return raw;

    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = raw;
    ctx.fillRect(0, 0, 1, 1);

    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const hex = (n: number) => n.toString(16).padStart(2, "0");
    // Monaco shows anything but hex as plain red.
    return `#${hex(r)}${hex(g)}${hex(b)}${a === 255 ? "" : hex(a)}`;
  } catch {
    return raw;
  }
}

/** VS Code's default theme (see globals.css) in Monaco's token names. Monaco's
 * own themes are VS Code's older ones, so none of their rules are inherited. */
const CODE_COLORS: [string, string[]][] = [
  ["--foreground", ["", "delimiter", "operator", "identifier", "attribute.value.html"]],
  ["--code-comment", ["comment"]],
  ["--code-keyword", ["keyword", "string.escape", "operator.sql", "keyword.operator"]],
  [
    "--code-constant",
    [
      "number",
      "constant",
      "attribute.name",
      "attribute.value.css",
      "attribute.value.number",
      "attribute.value.unit",
      "attribute.value.hex",
      "variable.predefined",
      "keyword.json",
      "string.link",
    ],
  ],
  ["--code-type", ["type", "variable", "namespace", "annotation"]],
  // Monaco calls Python's quotes escapes.
  ["--code-string", ["string", "string.escape.python", "regexp", "attribute.value"]],
  ["--code-tag", ["tag", "metatag", "string.key.json", "string.quote"]],
  ["--code-function", ["predefined"]],
];

/** Defines/redefines a single "app" Monaco theme from the app's current
 * CSS custom properties and switches every mounted editor to it. Called
 * again on every theme toggle rather than pre-baking two static palettes,
 * since light/dark values live under the same variable names and can only
 * be read one mode at a time from the live DOM. */
export function applyMonacoTheme(monaco: Monaco, mode: "dark" | "light") {
  monaco.editor.defineTheme("app", {
    base: mode === "dark" ? "vs-dark" : "vs",
    inherit: false,
    rules: CODE_COLORS.flatMap(([name, tokens]) => {
      const foreground = resolveCssVar(name).slice(1);
      return tokens.map((token) => ({ token, foreground }));
    }),
    colors: {
      "editor.background": resolveCssVar("--color-editor"),
      "editor.foreground": resolveCssVar("--foreground"),
      "editorGutter.background": resolveCssVar("--color-editor-gutter"),
      "editorLineNumber.foreground": resolveCssVar("--code-line-number"),
      "editorLineNumber.activeForeground": resolveCssVar("--code-line-number-active"),
      "editor.lineHighlightBackground": resolveCssVar("--code-line"),
      "editor.selectionBackground": resolveCssVar("--code-selection"),
      "editor.wordHighlightBackground": resolveCssVar("--code-same-word"),
      "editor.wordHighlightStrongBackground": resolveCssVar("--code-same-word"),
      "editor.selectionHighlightBackground": resolveCssVar("--code-same-word"),
      "editorWidget.background": resolveCssVar("--color-popover"),
      "editorWidget.border": resolveCssVar("--color-border"),
      "editorHoverWidget.background": resolveCssVar("--color-popover"),
      "editorHoverWidget.border": resolveCssVar("--color-border"),
      "editorSuggestWidget.background": resolveCssVar("--color-popover"),
      "editorSuggestWidget.border": resolveCssVar("--color-border"),
      "editorSuggestWidget.selectedBackground": resolveCssVar("--color-accent"),
      "editorSuggestWidget.selectedForeground": resolveCssVar(
        "--color-accent-foreground",
      ),
    },
  });
  monaco.editor.setTheme("app");
}
