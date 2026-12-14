import { type ProjectFile, setTemplateStarter } from "@/lib/languages";
import { type TemplateBundle, templateBundleUrl } from "@/lib/templates";

/** Folder of playground plumbing inside a template (its start script). */
export const PLAYGROUND_DIR = ".playground/";

export interface TemplateFiles {
  /** Every file, as the sandbox gets it: text, or bytes for binary assets. */
  all: Record<string, string | Uint8Array>;
  /** Editable text files, sorted, without the playground plumbing. */
  editable: ProjectFile[];
}

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Explorer order: within a folder, subfolders first, then files, by name. */
export function compareTreePaths(a: string, b: string): number {
  const pa = a.split("/");
  const pb = b.split("/");
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    if (pa[i] === pb[i]) continue;
    const aIsDir = i < pa.length - 1;
    const bIsDir = i < pb.length - 1;
    if (aIsDir !== bIsDir) return aIsDir ? -1 : 1;
    return pa[i].localeCompare(pb[i]);
  }
  return pa.length - pb.length;
}

/** Fetches a template's generated bundle (public/runtimes/templates). */
export async function loadTemplateFiles(slug: string, signal?: AbortSignal) {
  const res = await fetch(templateBundleUrl(slug), { signal });
  if (!res.ok)
    throw new Error(`Couldn't load the ${slug} template (HTTP ${res.status}).`);
  const bundle = (await res.json()) as TemplateBundle;
  const all: TemplateFiles["all"] = {};
  const editable: ProjectFile[] = [];
  for (const [path, content] of Object.entries(bundle.files)) {
    if (typeof content === "string") {
      all[path] = content;
      if (!path.startsWith(PLAYGROUND_DIR)) editable.push({ path, content });
    } else {
      all[path] = decodeBase64(content.base64);
    }
  }
  editable.sort((a, b) => compareTreePaths(a.path, b.path));
  return { all, editable } satisfies TemplateFiles;
}

const loaded = new Map<string, TemplateFiles>();

/** A template's files if they've already been loaded in this page. */
export function peekTemplateFiles(slug: string): TemplateFiles | null {
  return loaded.get(slug) ?? null;
}

/**
 * Loads a template once per page and registers its editable files as the
 * starter of its playground (see getLanguage in src/lib/languages).
 */
export async function loadTemplate(slug: string, signal?: AbortSignal) {
  const cached = loaded.get(slug);
  if (cached) return cached;
  const files = await loadTemplateFiles(slug, signal);
  loaded.set(slug, files);
  setTemplateStarter(slug, files.editable);
  return files;
}
