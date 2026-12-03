/**
 * Local drafts: the open project is kept in localStorage while the student
 * works, so a reload, Back, or switching language never loses it. A project
 * that has never been saved has one draft per language; a saved project
 * (with a playgroundId) has its own draft holding its unsaved changes.
 */
import type { ProjectFile } from "@/lib/languages";
import { sanitizeTheory } from "@/lib/theory";

export interface Draft {
  projectName: string;
  files: ProjectFile[];
  folders: string[];
  theory: string;
  openTabs: string[];
  activePath: string | null;
  savedAt: number;
}

const PREFIX = "playground:draft:v1:";

export function draftKey(language: string, playgroundId: string | null): string {
  return playgroundId ? `${PREFIX}id:${playgroundId}` : `${PREFIX}lang:${language}`;
}

export function readDraft(key: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (!Array.isArray(d?.files) || d.files.length === 0) return null;
    if (
      !d.files.every((f) => typeof f?.path === "string" && typeof f.content === "string")
    )
      return null;
    return {
      projectName: typeof d.projectName === "string" ? d.projectName : "",
      files: d.files,
      folders: Array.isArray(d.folders)
        ? d.folders.filter((x) => typeof x === "string")
        : [],
      theory: sanitizeTheory(d.theory),
      openTabs: Array.isArray(d.openTabs)
        ? d.openTabs.filter((p) => d.files.some((f) => f.path === p))
        : [],
      activePath:
        typeof d.activePath === "string" && d.files.some((f) => f.path === d.activePath)
          ? d.activePath
          : null,
      savedAt: typeof d.savedAt === "number" ? d.savedAt : 0,
    };
  } catch {
    return null;
  }
}

/** Returns false when the browser refused to store it (full, or disabled). */
export function writeDraft(key: string, draft: Draft): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to do — storage is unavailable.
  }
}

/** The parts of a project that count as "the student's work". */
export function workSnapshot(p: {
  projectName: string;
  files: ProjectFile[];
  folders: string[];
  theory: string;
}): string {
  return JSON.stringify([p.projectName, p.files, p.folders, p.theory]);
}

/** Whether drafts can be kept at all (localStorage can be disabled). */
export function draftsAvailable(): boolean {
  try {
    const probe = `${PREFIX}probe`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
