/**
 * Builds the srcDoc for the preview iframe (HTML/CSS/JS and React projects).
 *
 * - Every `<link href>` / `<script src>` that points at a project file
 *   (relative to the HTML file) is swapped for that file's live content.
 * - `<script type="module">` and .jsx/.ts/.tsx scripts go through the module
 *   graph (imports between files, JSX, TypeScript, React).
 * - The console bridge is injected first so it also catches head scripts.
 * - Nothing else is injected — in particular no CSS framework, so the
 *   preview renders exactly what the user wrote.
 */
import type { ProjectFile } from "@/lib/languages";
import { dirname, resolveRelative } from "@/lib/project-files";
import {
  CONSOLE_BRIDGE,
  LINK_BRIDGE,
  type PreviewStorage,
  STORAGE_BRIDGE,
} from "./console-bridge";
import { toDataUrl } from "./data-url";
import { protectLoops } from "./loop-protect";
import { buildModuleGraph, loadReactVendor, ModuleGraphError } from "./modules";

const LINK_HREF = /(<link\b[^>]*?\bhref\s*=\s*)(["'])([^"']+)\2/gi;
const SCRIPT_TAG = /<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>/gi;
/** <script> without a src attribute, and its code. */
const INLINE_SCRIPT = /<script\b((?:(?!\bsrc\s*=)[^>])*)>([\s\S]*?)<\/script>/gi;
const HEAD_OPEN = /<head\b[^>]*>/i;
const HTML_OPEN = /<html\b[^>]*>/i;
const DOCTYPE = /^\s*<!doctype[^>]*>/i;

const EMPTY_DOCUMENT = "<!DOCTYPE html>\n<html>\n<head></head>\n<body></body>\n</html>";

function isExternal(ref: string) {
  return /^(?:[a-z]+:)?\/\//i.test(ref) || ref.startsWith("data:") || ref.startsWith("#");
}

function stripQuery(ref: string) {
  return ref.replace(/[?#].*$/, "");
}

function insertHead(html: string, content: string): string {
  for (const pattern of [HEAD_OPEN, HTML_OPEN, DOCTYPE]) {
    const match = pattern.exec(html);
    if (match) {
      const end = match.index + match[0].length;
      return html.slice(0, end) + content + html.slice(end);
    }
  }
  return content + html;
}

function insertBeforeLast(html: string, tag: string, content: string): string | null {
  const index = html.toLowerCase().lastIndexOf(tag);
  if (index === -1) return null;
  return html.slice(0, index) + content + html.slice(index);
}

function errorDocument(message: string): string {
  return `<!DOCTYPE html><html><head><script>${CONSOLE_BRIDGE}</script></head><body>
<pre style="font:13px/1.5 ui-monospace,Menlo,monospace;color:#b91c1c;padding:16px;white-space:pre-wrap">${message
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")}</pre>
<script>console.error(${JSON.stringify(message)})</script></body></html>`;
}

export interface PreviewOptions {
  /** React projects: JSX everywhere + the React vendor bundle. */
  react: boolean;
  /** Entry module for React projects without their own index.html. */
  entry?: string;
  /** localStorage / sessionStorage / cookies the page starts with. */
  storage?: PreviewStorage;
}

export async function buildPreviewDocument(
  files: ProjectFile[],
  htmlPath: string | null,
  options: PreviewOptions,
): Promise<string> {
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const vendor = options.react ? await loadReactVendor() : undefined;

  try {
    let doc: string;
    const baseDir = htmlPath ? dirname(htmlPath) : "";
    if (htmlPath && byPath.has(htmlPath)) {
      doc = byPath.get(htmlPath)?.trim()
        ? (byPath.get(htmlPath) as string)
        : EMPTY_DOCUMENT;
    } else if (options.react && options.entry) {
      doc = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body>
<div id="root"></div>
<script type="module" src="/${options.entry}"></script>
</body>
</html>`;
    } else {
      doc = EMPTY_DOCUMENT;
    }

    const findFile = (ref: string): string | null => {
      if (isExternal(ref)) return null;
      const path = ref.startsWith("/")
        ? resolveRelative("", stripQuery(ref))
        : resolveRelative(`${baseDir}/x`, stripQuery(ref));
      return byPath.has(path) ? path : null;
    };

    const referenced = new Set<string>();

    doc = doc.replace(LINK_HREF, (match, prefix: string, quote: string, ref: string) => {
      const path = findFile(ref);
      if (!path || !/\.css$/i.test(path)) return match;
      referenced.add(path);
      const css = `${byPath.get(path)}\n/*# sourceURL=${path} */`;
      return `${prefix}${quote}${toDataUrl("text/css", css)}${quote}`;
    });

    doc = doc.replace(
      SCRIPT_TAG,
      (match, before: string, quote: string, ref: string, after: string) => {
        const path = findFile(ref);
        if (!path) return match;
        referenced.add(path);
        const attrs = `${before} ${after}`;
        const isModule =
          /type\s*=\s*["']?module/i.test(attrs) || /\.(jsx|tsx?|mjs)$/i.test(path);
        if (isModule) {
          const url = buildModuleGraph(files, path, {
            jsx: options.react,
            vendor,
            loopProtect: true,
          });
          const cleaned = `${before}${after}`.replace(/\btype\s*=\s*(["'])[^"']*\1/i, "");
          return `<script type="module"${cleaned} src=${quote}${url}${quote}>`;
        }
        const js = `${protectLoops(byPath.get(path) ?? "", path)}\n//# sourceURL=${path}`;
        return `<script${before}src=${quote}${toDataUrl("text/javascript", js)}${quote}${after}>`;
      },
    );

    // Inline <script> blocks get loop protection too (line numbers count
    // from the start of the block).
    doc = doc.replace(INLINE_SCRIPT, (match, attrs: string, code: string) => {
      const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
      if (type && type !== "module" && !/javascript|ecmascript/.test(type)) return match;
      return `<script${attrs}>${protectLoops(code, htmlPath ?? "index.html")}</script>`;
    });

    // Projects saved before multi-file support never had to reference their
    // style.css / script.js — the root index.html still gets them injected.
    if (htmlPath === "index.html" && !options.react) {
      if (byPath.has("style.css") && !referenced.has("style.css")) {
        const tag = `<link rel="stylesheet" href="${toDataUrl("text/css", byPath.get("style.css") as string)}">\n`;
        doc = insertBeforeLast(doc, "</head>", tag) ?? insertHead(doc, tag);
      }
      if (byPath.has("script.js") && !referenced.has("script.js")) {
        const js = `${protectLoops(byPath.get("script.js") ?? "", "script.js")}\n//# sourceURL=script.js`;
        const tag = `<script src="${toDataUrl("text/javascript", js)}"></script>\n`;
        doc = insertBeforeLast(doc, "</body>", tag) ?? `${doc}\n${tag}`;
      }
    }

    const storage = STORAGE_BRIDGE(
      options.storage ?? { local: {}, session: {}, cookies: {} },
    );
    return insertHead(
      doc,
      `\n<script>${CONSOLE_BRIDGE}${LINK_BRIDGE}${storage}</script>\n`,
    );
  } catch (err) {
    if (err instanceof ModuleGraphError) return errorDocument(err.message);
    throw err;
  }
}
