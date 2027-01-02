"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";

import {
  clearDraft,
  type Draft,
  draftKey,
  readDraft,
  workSnapshot,
  writeDraft,
} from "@/lib/drafts";
import { getLanguage, type LanguageDef, type ProjectFile } from "@/lib/languages";
import {
  applyDiskChanges,
  applyDiskFolders,
  type DiskChange,
  dirname,
  isInside,
  normalizePath,
} from "@/lib/project-files";
import { DEFAULT_PROJECT_NAME, sanitizeProjectNameInput } from "@/lib/slugify";

export interface ConsoleLogEntry {
  id: string;
  level: "log" | "warn" | "error" | "info";
  message: string;
  timestamp: number;
}

interface Notice {
  text: string;
  /** Until the user closes it. */
  stays?: boolean;
}

interface PlaygroundState {
  language: string;
  projectName: string;
  files: ProjectFile[];
  /** Bumped when file contents are replaced outside the editor (draft restore,
   * reset, the Agent, the terminal) — the editor only takes contents from here
   * on this. */
  filesRevision: number;
  /** Explicitly created folders (folders containing files are implied). */
  folders: string[];
  openTabs: string[];
  activePath: string | null;
  theory: string;
  logs: ConsoleLogEntry[];
  /** Older console entries dropped to keep at most MAX_LOGS. */
  logsDropped: number;
  /** Bumped when a file is opened or made, so that the editor comes into view. */
  fileOpens: number;
  /** Bumped when the user runs the project. */
  userRunVersion: number;
  /** Bumped by Reset: then files that only the VM has go too. */
  resets: number;
  notice: Notice | null;
}

type Action =
  | { type: "SET_PROJECT_NAME"; name: string }
  | { type: "SET_FILE"; path: string; content: string }
  | { type: "REPLACE_FILE"; path: string; content: string }
  | { type: "OPEN_FILE"; path: string }
  | { type: "CLOSE_TAB"; path: string }
  | { type: "CREATE_FILE"; path: string; content: string }
  | { type: "CREATE_FOLDER"; path: string }
  | { type: "RENAME"; from: string; to: string }
  | { type: "DELETE"; path: string }
  | { type: "SET_THEORY"; content: string }
  | { type: "RESET_LOCAL" }
  | { type: "RESTORE_DRAFT"; draft: Draft }
  | { type: "SYNC_FROM_DISK"; changes: DiskChange[] }
  | { type: "RUN" }
  | { type: "ADD_LOGS"; entries: Omit<ConsoleLogEntry, "id">[] }
  | { type: "CLEAR_LOGS" }
  | { type: "SET_NOTICE"; notice: Notice | null };

function starterState(
  lang: LanguageDef,
): Pick<PlaygroundState, "language" | "files" | "folders" | "openTabs" | "activePath"> {
  const files = lang.starter.map((f) => ({ ...f }));
  const first = lang.openFirst ?? lang.entry;
  return {
    language: lang.slug,
    files,
    folders: [],
    // A project with packages is mostly config files: only the first one opens.
    openTabs: lang.install ? [first] : files.map((f) => f.path),
    activePath: first,
  };
}

function initialState(language: string): PlaygroundState {
  return {
    ...starterState(getLanguage(language)),
    projectName: DEFAULT_PROJECT_NAME,
    theory: "",
    logs: [],
    logsDropped: 0,
    filesRevision: 0,
    fileOpens: 0,
    userRunVersion: 0,
    resets: 0,
    notice: null,
  };
}

function renamePath(path: string, from: string, to: string) {
  return isInside(path, from) ? to + path.slice(from.length) : path;
}

/** Console entries kept for the preview's Console section. */
const MAX_LOGS = 1000;

function playgroundReducer(state: PlaygroundState, action: Action): PlaygroundState {
  switch (action.type) {
    case "SET_PROJECT_NAME": {
      const clean = sanitizeProjectNameInput(action.name).replace(/^-|-$/g, "");
      return { ...state, projectName: clean || DEFAULT_PROJECT_NAME };
    }
    case "SET_FILE":
      return {
        ...state,
        files: state.files.map((f) =>
          f.path === action.path ? { ...f, content: action.content } : f,
        ),
      };
    case "REPLACE_FILE":
      return {
        ...state,
        files: state.files.map((f) =>
          f.path === action.path ? { ...f, content: action.content } : f,
        ),
        filesRevision: state.filesRevision + 1,
      };
    case "OPEN_FILE":
      if (!state.files.some((f) => f.path === action.path)) return state;
      return {
        ...state,
        fileOpens: state.fileOpens + 1,
        activePath: action.path,
        openTabs: state.openTabs.includes(action.path)
          ? state.openTabs
          : [...state.openTabs, action.path],
      };
    case "CLOSE_TAB": {
      const index = state.openTabs.indexOf(action.path);
      const openTabs = state.openTabs.filter((p) => p !== action.path);
      const activePath =
        state.activePath === action.path
          ? (openTabs[Math.min(index, openTabs.length - 1)] ?? null)
          : state.activePath;
      return { ...state, openTabs, activePath };
    }
    case "CREATE_FILE": {
      if (state.files.some((f) => f.path === action.path)) return state;
      return {
        ...state,
        fileOpens: state.fileOpens + 1,
        files: [...state.files, { path: action.path, content: action.content }],
        folders: state.folders.filter((d) => !isInside(action.path, d)),
        openTabs: [...state.openTabs, action.path],
        activePath: action.path,
      };
    }
    case "CREATE_FOLDER":
      if (state.folders.includes(action.path)) return state;
      return { ...state, folders: [...state.folders, action.path] };
    case "RENAME": {
      const { from, to } = action;
      return {
        ...state,
        files: state.files.map((f) => ({ ...f, path: renamePath(f.path, from, to) })),
        folders: state.folders.map((d) => renamePath(d, from, to)),
        openTabs: state.openTabs.map((p) => renamePath(p, from, to)),
        activePath: state.activePath ? renamePath(state.activePath, from, to) : null,
      };
    }
    case "DELETE": {
      const files = state.files.filter((f) => !isInside(f.path, action.path));
      const openTabs = state.openTabs.filter((p) => !isInside(p, action.path));
      // Keep the parent folder visible even if the deletion emptied it.
      const parent = dirname(action.path);
      const folders = state.folders.filter((d) => !isInside(d, action.path));
      if (parent && !folders.includes(parent)) folders.push(parent);
      const activePath =
        state.activePath && isInside(state.activePath, action.path)
          ? (openTabs[0] ?? null)
          : state.activePath;
      return { ...state, files, folders, openTabs, activePath };
    }
    case "SET_THEORY":
      return { ...state, theory: action.content };
    case "RESTORE_DRAFT": {
      const { draft } = action;
      const activePath = draft.activePath ?? draft.openTabs[0] ?? draft.files[0].path;
      return {
        ...state,
        projectName: draft.projectName || state.projectName,
        files: draft.files,
        folders: draft.folders,
        theory: draft.theory,
        openTabs: draft.openTabs.length ? draft.openTabs : [activePath],
        activePath,
        filesRevision: state.filesRevision + 1,
      };
    }
    case "RESET_LOCAL":
      return {
        ...state,
        ...starterState(getLanguage(state.language)),
        projectName: DEFAULT_PROJECT_NAME,
        theory: "",
        notice: null,
        resets: state.resets + 1,
        filesRevision: state.filesRevision + 1,
      };
    case "SYNC_FROM_DISK": {
      const files = applyDiskChanges(state.files, action.changes);
      const folders = applyDiskFolders(state.folders, action.changes);
      if (files === state.files)
        return folders === state.folders ? state : { ...state, folders };
      const exists = (path: string | null) => files.some((f) => f.path === path);
      const openTabs = state.openTabs.filter(exists);
      return {
        ...state,
        files,
        folders,
        openTabs,
        activePath: exists(state.activePath) ? state.activePath : (openTabs[0] ?? null),
        filesRevision: state.filesRevision + 1,
      };
    }
    case "RUN":
      return { ...state, userRunVersion: state.userRunVersion + 1 };
    case "ADD_LOGS": {
      const logs = [
        ...state.logs,
        ...action.entries.map((entry) => ({
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        })),
      ];
      const overflow = Math.max(0, logs.length - MAX_LOGS);
      return {
        ...state,
        logs: overflow ? logs.slice(overflow) : logs,
        logsDropped: state.logsDropped + overflow,
      };
    }
    case "CLEAR_LOGS":
      return { ...state, logs: [], logsDropped: 0 };
    case "SET_NOTICE":
      return { ...state, notice: action.notice };
    default:
      return state;
  }
}

export interface PlaygroundActions {
  setProjectName: (name: string) => void;
  setFileContent: (path: string, content: string) => void;
  /** Replaces a file's contents from outside the editor (the Agent). */
  replaceFile: (path: string, content: string) => void;
  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  /** Returns an error message, or null when the file was created. */
  createFile: (path: string, content?: string) => string | null;
  createFolder: (path: string) => string | null;
  renamePath: (from: string, to: string) => string | null;
  deletePath: (path: string) => void;
  setTheory: (content: string) => void;
  addLog: (entry: Omit<ConsoleLogEntry, "id">) => void;
  addLogs: (entries: Omit<ConsoleLogEntry, "id">[]) => void;
  clearLogs: () => void;
  closeNotice: () => void;
  /** Takes over files that changed inside the VM (npm install, touch, rm). */
  syncFromDisk: (changes: DiskChange[]) => void;
  /** Runs the project. */
  refresh: () => void;
  reset: () => void;
}

interface PlaygroundContextValue {
  state: PlaygroundState;
  lang: LanguageDef;
  actions: PlaygroundActions;
}

const PlaygroundContext = createContext<PlaygroundContextValue | null>(null);

/** Characters; files over this are left out of a draft that doesn't fit. */
const BIG_FILE = 50_000;
const INVALID_NAME = /[<>:"|?*]/;

export function PlaygroundProvider({
  language,
  children,
}: {
  language: string;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(playgroundReducer, language, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // ---- local drafts (see lib/drafts) ---------------------------------
  /** Snapshot of the starter; a draft is only kept while the work differs
   * from it. Null until drafts are set up. */
  const baseline = useRef<string | null>(null);
  /** False when the browser refused the last draft — then leaving warns. */
  const draftStored = useRef(true);
  /** The work and the draft's savedAt when this tab last loaded or stored it. */
  const last = useRef({ work: "", savedAt: 0 });

  function storeDraft() {
    const s = stateRef.current;
    if (baseline.current === null) return;
    const key = draftKey(s.language);
    const work = workSnapshot(s);
    // Nothing new here, and another tab has stored newer work: that stays.
    if (work === last.current.work) {
      const savedAt = readDraft(key)?.savedAt ?? 0;
      if (savedAt !== last.current.savedAt) return;
    }
    if (work === baseline.current) {
      clearDraft(key);
      draftStored.current = true;
      last.current = { work, savedAt: 0 };
      return;
    }
    const draft = {
      projectName: s.projectName,
      files: s.files,
      folders: s.folders,
      theory: s.theory,
      openTabs: s.openTabs,
      activePath: s.activePath,
      savedAt: Date.now(),
    };
    // With no room for everything, big files (mostly what programs wrote) are left to
    // the VM's disk, which gives them back on opening.
    const stored =
      writeDraft(key, draft) ||
      writeDraft(key, {
        ...draft,
        files: draft.files.filter((f) => f.content.length <= BIG_FILE),
      });
    if (stored) last.current = { work, savedAt: draft.savedAt };
    // Said once, not again on every key press after it was closed.
    else if (draftStored.current)
      dispatch({
        type: "SET_NOTICE",
        notice: {
          text: "Your browser's storage is full: changes are no longer saved here",
          stays: true,
        },
      });
    draftStored.current = stored;
  }

  // Keep the draft current while the student works (debounced).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the work itself is the trigger.
  useEffect(() => {
    const timer = setTimeout(storeDraft, 400);
    return () => clearTimeout(timer);
  }, [
    state.files,
    state.folders,
    state.theory,
    state.projectName,
    state.openTabs,
    state.activePath,
  ]);

  // Write it right away when the page is being left (or this project is
  // swapped for another language's), and only warn when the browser
  // couldn't store it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: storeDraft only reads refs; listeners are added once.
  useEffect(() => {
    const onHide = () => storeDraft();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      storeDraft();
      if (!draftStored.current) e.preventDefault();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      storeDraft();
    };
  }, []);

  // The panels appear once the draft is in: they never start on other files,
  // and nothing of them is prerendered with defaults that would flash first.
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    baseline.current = workSnapshot(initialState(language));
    const draft = readDraft(draftKey(language));
    last.current = {
      work: draft ? workSnapshot(draft) : baseline.current,
      savedAt: draft?.savedAt ?? 0,
    };
    if (draft && workSnapshot(draft) !== baseline.current) {
      dispatch({ type: "RESTORE_DRAFT", draft });
      dispatch({ type: "SET_NOTICE", notice: { text: "Restored your last work" } });
    }
    setReady(true);
  }, [language]);

  useEffect(() => {
    if (!state.notice || state.notice.stays) return;
    const timer = setTimeout(() => dispatch({ type: "SET_NOTICE", notice: null }), 3000);
    return () => clearTimeout(timer);
  }, [state.notice]);

  function reset() {
    clearDraft(draftKey(stateRef.current.language));
    dispatch({ type: "RESET_LOCAL" });
  }

  function validateNewPath(raw: string, ignore?: string): string | { error: string } {
    const path = normalizePath(raw);
    if (!path) return { error: "Name can't be empty." };
    if (INVALID_NAME.test(path)) return { error: "Names can't contain < > : \" | ? *" };
    const { files, folders } = stateRef.current;
    const taken =
      files.some(
        (f) => f.path === path || isInside(f.path, path) || isInside(path, f.path),
      ) || folders.includes(path);
    if (taken && path !== ignore) return { error: `"${path}" already exists.` };
    return path;
  }

  const actions: PlaygroundActions = {
    setProjectName: (name) => dispatch({ type: "SET_PROJECT_NAME", name }),
    setFileContent: (path, content) => dispatch({ type: "SET_FILE", path, content }),
    replaceFile: (path, content) => dispatch({ type: "REPLACE_FILE", path, content }),
    openFile: (path) => dispatch({ type: "OPEN_FILE", path }),
    closeTab: (path) => dispatch({ type: "CLOSE_TAB", path }),
    createFile: (raw, content = "") => {
      const result = validateNewPath(raw);
      if (typeof result !== "string") return result.error;
      dispatch({ type: "CREATE_FILE", path: result, content });
      return null;
    },
    createFolder: (raw) => {
      const result = validateNewPath(raw);
      if (typeof result !== "string") return result.error;
      dispatch({ type: "CREATE_FOLDER", path: result });
      return null;
    },
    renamePath: (from, raw) => {
      const to = normalizePath(raw);
      if (to === from) return null;
      if (isInside(to, from)) return "Can't move a folder inside itself.";
      const result = validateNewPath(raw, from);
      if (typeof result !== "string") return result.error;
      dispatch({ type: "RENAME", from, to: result });
      return null;
    },
    deletePath: (path) => dispatch({ type: "DELETE", path }),
    setTheory: (content) => dispatch({ type: "SET_THEORY", content }),
    addLog: (entry) => dispatch({ type: "ADD_LOGS", entries: [entry] }),
    addLogs: (entries) => dispatch({ type: "ADD_LOGS", entries }),
    clearLogs: () => dispatch({ type: "CLEAR_LOGS" }),
    closeNotice: () => dispatch({ type: "SET_NOTICE", notice: null }),
    syncFromDisk: (changes) => dispatch({ type: "SYNC_FROM_DISK", changes }),
    refresh: () => dispatch({ type: "RUN" }),
    reset,
  };

  return (
    <PlaygroundContext value={{ state, lang: getLanguage(state.language), actions }}>
      {ready && children}
    </PlaygroundContext>
  );
}

export function usePlayground() {
  const ctx = useContext(PlaygroundContext);
  if (!ctx) {
    throw new Error("usePlayground must be used within a PlaygroundProvider");
  }
  return ctx;
}
