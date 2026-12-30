"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
  useRef,
} from "react";

import {
  createPlaygroundUrl,
  deletePlaygroundUrl,
  findPlaygroundUrlByShortURL,
  getPlaygroundUrlById,
  longUrlMatchesShortUrl,
  PlaygroundApiError,
  type PlaygroundStateData,
  type UrlRecord,
  updatePlaygroundUrl,
} from "@/lib/api/playground-url";
import {
  clearDraft,
  type Draft,
  draftKey,
  readDraft,
  workSnapshot,
  writeDraft,
} from "@/lib/drafts";
import { getLanguage, type LanguageDef, type ProjectFile } from "@/lib/languages";
import { dirname, isInside, normalizePath } from "@/lib/project-files";
import { DEFAULT_PROJECT_NAME, sanitizeProjectNameInput } from "@/lib/slugify";
import { sanitizeTheory } from "@/lib/theory";

export type PendingAction = "create" | "save" | "share" | "reset" | "load" | null;

export interface ConsoleLogEntry {
  id: string;
  level: "log" | "warn" | "error" | "info";
  message: string;
  timestamp: number;
}

interface HydratePayload {
  projectName: string;
  language: string;
  files: ProjectFile[];
  folders: string[];
  theory: string;
  record: UrlRecord;
}

interface PlaygroundState {
  language: string;
  projectName: string;
  files: ProjectFile[];
  /** Bumped when file contents are replaced outside the editor (load, draft
   * restore, reset) — the editor only takes contents from here on this. */
  filesRevision: number;
  /** Explicitly created folders (folders containing files are implied). */
  folders: string[];
  openTabs: string[];
  activePath: string | null;
  theory: string;
  logs: ConsoleLogEntry[];
  /** Older console entries dropped to keep at most MAX_LOGS. */
  logsDropped: number;
  /** Bumped on every run request (mount, load, reset, Run, auto-run) — the
   * live preview rebuilds on it. */
  runVersion: number;
  /** Bumped only when the user explicitly runs — programs (Python, SQL, …)
   * execute on this, so opening a page never starts a 13 MB download. */
  userRunVersion: number;
  playgroundId: string | null;
  shortURL: string | null;
  shareableUrl: string | null;
  canShare: boolean;
  pendingAction: PendingAction;
  actionError: string | null;
  notice: string | null;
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
  | { type: "RUN"; user?: boolean }
  | { type: "ADD_LOGS"; entries: Omit<ConsoleLogEntry, "id">[] }
  | { type: "CLEAR_LOGS" }
  | { type: "HYDRATE"; payload: HydratePayload }
  | { type: "SET_RECORD_META"; record: UrlRecord }
  | { type: "SET_PENDING_ACTION"; action: PendingAction }
  | { type: "SET_ACTION_ERROR"; message: string | null }
  | { type: "SET_NOTICE"; message: string | null };

function starterState(
  lang: LanguageDef,
): Pick<PlaygroundState, "language" | "files" | "folders" | "openTabs" | "activePath"> {
  const files = lang.starter.map((f) => ({ ...f }));
  return {
    language: lang.slug,
    files,
    folders: [],
    openTabs: files.map((f) => f.path),
    activePath: lang.openFirst ?? lang.entry,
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
    runVersion: 0,
    userRunVersion: 0,
    playgroundId: null,
    shortURL: null,
    shareableUrl: null,
    canShare: false,
    pendingAction: null,
    actionError: null,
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
      const clean = sanitizeProjectNameInput(action.name);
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
        runVersion: state.runVersion + 1,
      };
    }
    case "RESET_LOCAL":
      return {
        ...state,
        ...starterState(getLanguage(state.language)),
        projectName: DEFAULT_PROJECT_NAME,
        theory: "",
        playgroundId: null,
        shortURL: null,
        shareableUrl: null,
        canShare: false,
        actionError: null,
        notice: null,
        filesRevision: state.filesRevision + 1,
        runVersion: state.runVersion + 1,
      };
    case "RUN":
      return {
        ...state,
        runVersion: state.runVersion + 1,
        userRunVersion: action.user ? state.userRunVersion + 1 : state.userRunVersion,
      };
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
    case "HYDRATE": {
      const { payload } = action;
      const lang = getLanguage(payload.language);
      const entry = payload.files.some((f) => f.path === lang.entry)
        ? lang.entry
        : (payload.files[0]?.path ?? null);
      return {
        ...state,
        language: lang.slug,
        projectName: payload.projectName,
        files: payload.files,
        folders: payload.folders,
        openTabs: entry ? [entry] : [],
        activePath: entry,
        theory: payload.theory,
        playgroundId: payload.record.id,
        shortURL: payload.record.shortURL,
        shareableUrl: payload.record.shareable_url,
        canShare: longUrlMatchesShortUrl(payload.record),
        filesRevision: state.filesRevision + 1,
        runVersion: state.runVersion + 1,
      };
    }
    case "SET_RECORD_META":
      return {
        ...state,
        playgroundId: action.record.id,
        shortURL: action.record.shortURL,
        shareableUrl: action.record.shareable_url,
        canShare: longUrlMatchesShortUrl(action.record),
      };
    case "SET_PENDING_ACTION":
      return { ...state, pendingAction: action.action };
    case "SET_ACTION_ERROR":
      return { ...state, actionError: action.message };
    case "SET_NOTICE":
      return { ...state, notice: action.message };
    default:
      return state;
  }
}

/** Converts a saved record (v1: html/css/js only, or v2: full file tree). */
function payloadFromRecord(record: UrlRecord): Omit<HydratePayload, "record"> {
  const data = record.urlState?.data;
  const projectName = data?.projectName ?? DEFAULT_PROJECT_NAME;
  const theory = sanitizeTheory(data?.theory);
  if (data?.files && data.files.length > 0) {
    return {
      projectName,
      theory,
      language: getLanguage(data.language).slug,
      files: data.files.map((f) => ({
        path: normalizePath(f.path),
        content: f.content ?? "",
      })),
      folders: (data.folders ?? []).map(normalizePath).filter(Boolean),
    };
  }
  const starter = getLanguage("html").starter;
  const fallback = (path: string) => starter.find((f) => f.path === path)?.content ?? "";
  return {
    projectName,
    theory,
    language: "html",
    files: [
      { path: "index.html", content: data?.html ?? fallback("index.html") },
      { path: "style.css", content: data?.css ?? fallback("style.css") },
      { path: "script.js", content: data?.js ?? fallback("script.js") },
    ],
    folders: [],
  };
}

function toSaveData(state: PlaygroundState): PlaygroundStateData {
  const content = (path: string) =>
    state.files.find((f) => f.path === path)?.content ?? "";
  return {
    projectName: state.projectName,
    theory: state.theory,
    language: state.language,
    files: state.files,
    folders: state.folders,
    html: content("index.html"),
    css: content("style.css"),
    js: content("script.js"),
  };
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
  refresh: () => Promise<void>;
  save: () => Promise<boolean>;
  share: () => Promise<boolean>;
  reset: () => Promise<boolean>;
}

interface PlaygroundContextValue {
  state: PlaygroundState;
  lang: LanguageDef;
  actions: PlaygroundActions;
  /** True when this session only has read access (opened via a shared
   * link's ?a=r). Theory becomes non-editable and Save/Reset disappear. */
  isReadOnly: boolean;
}

const PlaygroundContext = createContext<PlaygroundContextValue | null>(null);

function errorMessage(err: unknown): string {
  if (err instanceof PlaygroundApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

const INVALID_NAME = /[<>:"|?*]/;

export function PlaygroundProvider({
  language,
  children,
}: {
  language: string;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(playgroundReducer, language, initialState);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isReadOnly = searchParams.get("a") === "r";

  const stateRef = useRef(state);
  stateRef.current = state;

  // ---- local drafts (see lib/drafts) ---------------------------------
  /** Snapshot of the work as last loaded or saved; a draft is only kept
   * while the work differs from it. Null until drafts are set up. */
  const baseline = useRef<string | null>(null);
  /** False when the browser refused the last draft — then leaving warns. */
  const draftStored = useRef(true);
  /** False once the user has moved on, e.g. to another language. */
  const mounted = useRef(false);

  /** Restores the draft for this project (if any) and starts keeping one. */
  function startDrafts(playgroundId: string | null, loaded: string) {
    baseline.current = loaded;
    if (isReadOnly) return;
    const draft = readDraft(draftKey(stateRef.current.language, playgroundId));
    if (draft && workSnapshot(draft) !== loaded) {
      dispatch({ type: "RESTORE_DRAFT", draft });
      dispatch({ type: "SET_NOTICE", message: "Restored your unsaved changes" });
    }
  }

  function storeDraft() {
    const s = stateRef.current;
    if (baseline.current === null || isReadOnly) return;
    const key = draftKey(s.language, s.playgroundId);
    if (workSnapshot(s) === baseline.current) {
      clearDraft(key);
      draftStored.current = true;
      return;
    }
    draftStored.current = writeDraft(key, {
      projectName: s.projectName,
      files: s.files,
      folders: s.folders,
      theory: s.theory,
      openTabs: s.openTabs,
      activePath: s.activePath,
      savedAt: Date.now(),
    });
    // The first Run gives a new project an id: its draft moves with it.
    if (s.playgroundId) clearDraft(draftKey(s.language, null));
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
    state.playgroundId,
  ]);

  // Write it right away when the page is being left (or this project is
  // swapped for another language's), and only warn when the browser
  // couldn't store it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: storeDraft only reads refs; listeners are added once.
  useEffect(() => {
    mounted.current = true;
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
      mounted.current = false;
    };
  }, []);

  /** The only way this file changes the URL: a request that finishes after the
   * user has left must not pull them back here. */
  function replaceUrl(url: string) {
    if (mounted.current) router.replace(url, { scroll: false });
  }

  function setRecordQueryParams(id: string, shortURL: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("playgroundId", id);
    params.set("shortURL", shortURL);
    replaceUrl(`${pathname}?${params.toString()}`);
  }

  function clearRecordQueryParams() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("playgroundId");
    params.delete("shortURL");
    const query = params.toString();
    replaceUrl(query ? `${pathname}?${query}` : pathname);
  }

  function applyRecordMeta(record: UrlRecord) {
    dispatch({ type: "SET_RECORD_META", record });
    setRecordQueryParams(record.id, record.shortURL);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally runs once, on mount only.
  useEffect(() => {
    const idParam = searchParams.get("playgroundId");
    const shortParam = searchParams.get("shortURL");

    if (!idParam && !shortParam) {
      startDrafts(null, workSnapshot(stateRef.current));
      dispatch({ type: "RUN" });
      return;
    }

    dispatch({ type: "SET_PENDING_ACTION", action: "load" });
    const lookup = idParam
      ? getPlaygroundUrlById(idParam)
      : findPlaygroundUrlByShortURL(shortParam as string);

    lookup
      .then((record) => {
        if (!record) {
          throw new PlaygroundApiError("This playground link no longer exists.");
        }
        const payload = payloadFromRecord(record);
        dispatch({ type: "HYDRATE", payload: { ...payload, record } });
        startDrafts(record.id, workSnapshot(payload));
        // Keep the URL's /<language>/ segment in sync with the record.
        const params = new URLSearchParams(searchParams.toString());
        params.set("playgroundId", record.id);
        params.set("shortURL", record.shortURL);
        replaceUrl(`/${payload.language}/?${params.toString()}`);
      })
      .catch((err) => {
        dispatch({ type: "SET_ACTION_ERROR", message: errorMessage(err) });
        clearRecordQueryParams();
        startDrafts(null, workSnapshot(stateRef.current));
        dispatch({ type: "RUN" });
      })
      .finally(() => dispatch({ type: "SET_PENDING_ACTION", action: null }));
  }, []);

  useEffect(() => {
    if (!state.notice) return;
    const timer = setTimeout(() => dispatch({ type: "SET_NOTICE", message: null }), 3000);
    return () => clearTimeout(timer);
  }, [state.notice]);

  async function refresh() {
    dispatch({ type: "RUN", user: true });
    if (stateRef.current.playgroundId) return; // already created — purely local from here on
    if (isReadOnly) return; // never creates a record for a read-only viewer

    dispatch({ type: "SET_PENDING_ACTION", action: "create" });
    dispatch({ type: "SET_ACTION_ERROR", message: null });
    try {
      const record = await createPlaygroundUrl(toSaveData(stateRef.current));
      applyRecordMeta(record);
    } catch (err) {
      dispatch({ type: "SET_ACTION_ERROR", message: errorMessage(err) });
    } finally {
      dispatch({ type: "SET_PENDING_ACTION", action: null });
    }
  }

  async function save() {
    if (isReadOnly) return false;
    const current = stateRef.current;
    const { playgroundId, shortURL } = current;
    if (!playgroundId || !shortURL) return false;

    dispatch({ type: "SET_PENDING_ACTION", action: "save" });
    dispatch({ type: "SET_ACTION_ERROR", message: null });
    try {
      const record = await updatePlaygroundUrl(
        playgroundId,
        toSaveData(current),
        shortURL,
      );
      applyRecordMeta(record);
      // Saved: the record now holds this work, so the draft can go, unless
      // it already has newer edits.
      baseline.current = workSnapshot(current);
      const key = draftKey(current.language, playgroundId);
      const draft = readDraft(key);
      if (draft && workSnapshot(draft) === baseline.current) clearDraft(key);
      dispatch({ type: "SET_NOTICE", message: "Saved" });
      return true;
    } catch (err) {
      dispatch({ type: "SET_ACTION_ERROR", message: errorMessage(err) });
      return false;
    } finally {
      dispatch({ type: "SET_PENDING_ACTION", action: null });
    }
  }

  async function share() {
    const { shareableUrl, projectName } = stateRef.current;
    if (!shareableUrl) return false;

    dispatch({ type: "SET_PENDING_ACTION", action: "share" });
    dispatch({ type: "SET_ACTION_ERROR", message: null });
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ title: projectName, url: shareableUrl });
        } catch {
          // User cancelled the native share sheet — not an error.
        }
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareableUrl);
        dispatch({ type: "SET_NOTICE", message: "Link copied to clipboard" });
      }
      return true;
    } catch (err) {
      dispatch({ type: "SET_ACTION_ERROR", message: errorMessage(err) });
      return false;
    } finally {
      dispatch({ type: "SET_PENDING_ACTION", action: null });
    }
  }

  async function reset() {
    if (isReadOnly) return false;
    const { playgroundId } = stateRef.current;
    dispatch({ type: "SET_PENDING_ACTION", action: "reset" });
    dispatch({ type: "SET_ACTION_ERROR", message: null });
    try {
      if (playgroundId) {
        await deletePlaygroundUrl(playgroundId);
      }
      clearRecordQueryParams();
      const { language } = stateRef.current;
      clearDraft(draftKey(language, null));
      if (playgroundId) clearDraft(draftKey(language, playgroundId));
      baseline.current = workSnapshot({
        projectName: DEFAULT_PROJECT_NAME,
        files: getLanguage(language).starter,
        folders: [],
        theory: "",
      });
      dispatch({ type: "RESET_LOCAL" });
      return true;
    } catch (err) {
      dispatch({ type: "SET_ACTION_ERROR", message: errorMessage(err) });
      return false;
    } finally {
      dispatch({ type: "SET_PENDING_ACTION", action: null });
    }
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
    refresh,
    save,
    share,
    reset,
  };

  return (
    <PlaygroundContext
      value={{ state, lang: getLanguage(state.language), actions, isReadOnly }}
    >
      {children}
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
