/**
 * Turns the project's JS/TS/JSX files into a graph of ES modules the browser
 * can execute directly, with no bundler:
 *
 *  - each file is transpiled with sucrase (TypeScript, JSX → react/jsx-runtime)
 *  - relative imports are resolved against the project tree
 *  - `import "./x.css"` injects a <style> tag, `import data from "./x.json"` works
 *  - react / react-dom / react/jsx-runtime come from our self-hosted bundle
 *  - any other bare import (e.g. "lodash") is loaded from esm.sh
 *
 * This module (and sucrase) is only loaded on demand — see OutputPanel and TerminalPanel.
 *
 * Every module becomes a `data:` URL whose imports point at the data URLs of
 * its dependencies, so the result runs inside opaque-origin sandboxes.
 */
import { transform } from "sucrase";
import type { ProjectFile } from "@/lib/languages";
import { resolveRelative } from "@/lib/project-files";
import { toDataUrl } from "./data-url";
import { protectLoops } from "./loop-protect";

const RESOLVE_SUFFIXES = [
  "",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  "/index.js",
  "/index.jsx",
  "/index.ts",
  "/index.tsx",
];
const SCRIPT_EXT = /\.(m?js|jsx|ts|tsx)$/i;

// static `import ... from "x"`, `import "x"`, `export ... from "x"`
const STATIC_IMPORT =
  /(\b(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?)(["'])([^"'\n]+)\2/g;
// dynamic `import("x")`
const DYNAMIC_IMPORT = /(\bimport\s*\(\s*)(["'])([^"'\n]+)\2(\s*\))/g;

export class ModuleGraphError extends Error {}

interface Vendor {
  allUrl: string;
  names: Record<string, string[]>;
}

let vendorPromise: Promise<Vendor> | null = null;

/** Loads the self-hosted React bundle once (see scripts/prepare-runtimes.mjs). */
export function loadReactVendor(): Promise<Vendor> {
  vendorPromise ??= (async () => {
    const [code, names] = await Promise.all([
      fetch("/runtimes/react/react-all.js").then((r) => {
        if (!r.ok) throw new Error("Could not load the React runtime.");
        return r.text();
      }),
      fetch("/runtimes/react/react-exports.json").then((r) => r.json()),
    ]);
    // Named, so stack frames inside React read "react.production.js:1:2345"
    // instead of the bundle's whole URL-encoded source.
    return {
      allUrl: toDataUrl(
        "text/javascript",
        `${code}\n//# sourceURL=react.production.js`,
        "react.production.js",
      ),
      names,
    };
  })().catch((err) => {
    vendorPromise = null;
    throw err;
  });
  return vendorPromise;
}

function vendorShim(vendor: Vendor, spec: string): string {
  const names = (vendor.names[spec] ?? []).filter((n) => n !== "default");
  const code = `import { modules } from "${vendor.allUrl}";
const m = modules[${JSON.stringify(spec)}];
export default (m.default ?? m);
export const { ${names.join(", ")} } = m;
//# sourceURL=${spec}
`;
  return toDataUrl("text/javascript", code, spec);
}

function transpile(path: string, source: string, jsx: boolean): string {
  const transforms: ("typescript" | "jsx")[] = [];
  if (/\.tsx?$/i.test(path)) transforms.push("typescript");
  if (jsx || /\.(jsx|tsx)$/i.test(path)) transforms.push("jsx");
  if (transforms.length === 0) {
    // Plain JS still goes through the parser: a syntax error is reported
    // here with its file and line, not later as an anonymous module error.
    transform(source, { transforms: [], disableESTransforms: true });
    return source;
  }
  return transform(source, {
    transforms,
    jsxRuntime: "automatic",
    production: true,
    filePath: path,
    disableESTransforms: true,
  }).code;
}

export function buildModuleGraph(
  files: ProjectFile[],
  entry: string,
  options: {
    jsx: boolean;
    vendor?: Vendor;
    /** Collects the npm packages the graph imports: URL → package name. */
    packages?: Map<string, string>;
    /** Guard every loop (previews; see loop-protect.ts). */
    loopProtect?: boolean;
  },
): string {
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const urls = new Map<string, string>();
  const visiting = new Set<string>();

  const resolveFile = (from: string, spec: string): string | null => {
    const base = resolveRelative(from, spec);
    for (const suffix of RESOLVE_SUFFIXES) {
      if (byPath.has(base + suffix)) return base + suffix;
    }
    // TypeScript's ESM convention: "./utils.js" means utils.ts in the source.
    const stem = base.replace(/\.(m?js|jsx)$/i, "");
    if (stem !== base) {
      for (const ext of [".ts", ".tsx"]) if (byPath.has(stem + ext)) return stem + ext;
    }
    return null;
  };

  const moduleUrl = (path: string): string => {
    const cached = urls.get(path);
    if (cached) return cached;
    if (visiting.has(path)) {
      throw new ModuleGraphError(
        `Circular import involving ${path} isn't supported yet.`,
      );
    }
    visiting.add(path);
    const source = byPath.get(path) ?? "";
    let code: string;

    if (/\.css$/i.test(path)) {
      code = `const s = document.createElement("style");
s.setAttribute("data-file", ${JSON.stringify(path)});
s.textContent = ${JSON.stringify(source)};
document.head.appendChild(s);
export default ${JSON.stringify(source)};`;
    } else if (/\.json$/i.test(path)) {
      code = `export default ${source.trim() || "null"};`;
    } else if (SCRIPT_EXT.test(path)) {
      let transpiled: string;
      try {
        transpiled = transpile(path, source, options.jsx);
        if (options.loopProtect) transpiled = protectLoops(transpiled, path);
      } catch (err) {
        // sucrase: "Unexpected token (2:11)" → "SyntaxError: Unexpected token (main.js:2:11)"
        const message = (err as Error).message.replace(/^Error transforming [^:]*: /, "");
        const at = /\s*\((\d+):(\d+)\)$/.exec(message);
        throw new ModuleGraphError(
          at
            ? `SyntaxError: ${message.slice(0, at.index)} (${path}:${at[1]}:${at[2]})`
            : `${path}: ${message}`,
        );
      }
      const rewrite = (spec: string): string => {
        if (spec.startsWith("data:") || /^https?:\/\//.test(spec)) return spec;
        if (spec.startsWith(".") || spec.startsWith("/")) {
          const target = resolveFile(path, spec);
          if (!target)
            throw new ModuleGraphError(
              `Error: Cannot find module "${spec}" imported from ${path}. Check the file name and folder.`,
            );
          return moduleUrl(target);
        }
        if (options.vendor && spec in options.vendor.names)
          return vendorShim(options.vendor, spec);
        const url = `https://esm.sh/${spec}`;
        options.packages?.set(url, spec);
        return url;
      };
      code = transpiled
        .replace(
          STATIC_IMPORT,
          (_m, head: string, q: string, spec: string) =>
            `${head}${q}${rewrite(spec)}${q}`,
        )
        .replace(
          DYNAMIC_IMPORT,
          (_m, head: string, q: string, spec: string, tail: string) =>
            `${head}${q}${rewrite(spec)}${q}${tail}`,
        );
      code += `\n//# sourceURL=${path}`;
    } else {
      code = `export default ${JSON.stringify(source)};`;
    }

    visiting.delete(path);
    const url = toDataUrl("text/javascript", code, path);
    urls.set(path, url);
    return url;
  };

  if (!byPath.has(entry)) throw new ModuleGraphError(`Entry file "${entry}" not found.`);
  return moduleUrl(entry);
}
