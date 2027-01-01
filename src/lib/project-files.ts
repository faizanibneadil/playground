/** Pure helpers for the in-memory project file tree. Paths are POSIX-style,
 * relative, without a leading slash (e.g. "src/App.jsx"). */

import type { ProjectFile } from "./languages";

export function normalizePath(input: string): string {
  const parts: string[] = [];
  for (const raw of input.replace(/\\/g, "/").split("/")) {
    const part = raw.trim();
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

export function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function joinPath(dir: string, name: string): string {
  return normalizePath(dir ? `${dir}/${name}` : name);
}

export function isInside(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/** Every folder implied by the files plus the explicit (possibly empty) ones. */
export function allFolders(files: ProjectFile[], folders: string[]): string[] {
  const set = new Set<string>();
  const add = (p: string) => {
    let d = p;
    while (d) {
      set.add(d);
      d = dirname(d);
    }
  };
  for (const f of files) add(dirname(f.path));
  for (const f of folders) add(f);
  return [...set].sort();
}

export interface TreeNode {
  name: string;
  path: string;
  type: "file" | "folder";
  children: TreeNode[];
}

/** Folders first, then files, each alphabetically. */
export function buildTree(files: ProjectFile[], folders: string[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", type: "folder", children: [] };
  const byPath = new Map<string, TreeNode>([["", root]]);

  for (const folder of allFolders(files, folders)) {
    const node: TreeNode = {
      name: basename(folder),
      path: folder,
      type: "folder",
      children: [],
    };
    byPath.set(folder, node);
  }
  for (const folder of allFolders(files, folders)) {
    byPath.get(dirname(folder))?.children.push(byPath.get(folder) as TreeNode);
  }
  for (const file of files) {
    byPath.get(dirname(file.path))?.children.push({
      name: basename(file.path),
      path: file.path,
      type: "file",
      children: [],
    });
  }

  const sort = (node: TreeNode) => {
    node.children.sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === "folder" ? -1 : 1,
    );
    node.children.forEach(sort);
  };
  sort(root);
  return root.children;
}

/** A file changed inside the VM; null means it was deleted. A path that ends in "/" is
 * an empty folder. */
export interface DiskChange {
  path: string;
  content: string | null;
}

/** The files after changes made inside the VM; the same array when nothing differs. */
export function applyDiskChanges(
  files: ProjectFile[],
  changes: DiskChange[],
): ProjectFile[] {
  const contents = new Map(files.map((f) => [f.path, f.content]));
  let changed = false;
  for (const { path, content } of changes) {
    if (path.endsWith("/")) continue;
    if ((contents.get(path) ?? null) === content) continue;
    changed = true;
    if (content === null) contents.delete(path);
    else contents.set(path, content);
  }
  return changed ? [...contents].map(([path, content]) => ({ path, content })) : files;
}

/** The explicit folders after the same changes; the same array when nothing differs. */
export function applyDiskFolders(folders: string[], changes: DiskChange[]): string[] {
  const next = new Set(folders);
  for (const { path, content } of changes) {
    if (!path.endsWith("/")) continue;
    if (content === null) next.delete(path.slice(0, -1));
    else next.add(path.slice(0, -1));
  }
  return next.size === folders.length && folders.every((f) => next.has(f))
    ? folders
    : [...next];
}
