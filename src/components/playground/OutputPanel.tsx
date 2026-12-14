"use client";

import { loader, type Monaco } from "@monaco-editor/react";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  Globe,
  Info,
  Loader2,
  type LucideIcon,
  Play,
  RotateCw,
  Square,
  SquareTerminal,
  Trash2,
  Zap,
} from "lucide-react";
import type { editor } from "monaco-editor";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type ConsoleLogEntry, usePlayground } from "@/context/playground-context";
import { basename, dirname, resolveRelative } from "@/lib/project-files";
import type { PreviewStorage } from "@/lib/runtimes/console-bridge";
import { TIME_LIMITS_MS } from "@/lib/runtimes/limits";
import type { OutputLine, RunResult, SqlResultSet } from "@/lib/runtimes/types";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { PanelClose } from "./PanelClose";
import { PanelMaximize } from "./PanelMaximize";

const AUTO_RUN_DEBOUNCE_MS = 500;
const LOG_LEVELS: ReadonlySet<string> = new Set(["log", "info", "warn", "error"]);

interface ConsoleBridgeMessage {
  __playgroundConsole?: boolean;
  entries?: { level?: unknown; message?: unknown }[];
  /** A relative link was clicked in the preview (see LINK_BRIDGE). */
  __playgroundNavigate?: boolean;
  href?: unknown;
  /** Answer to a heartbeat ping (see CONSOLE_BRIDGE). */
  __playgroundPong?: unknown;
  /** The page changed its storage (see STORAGE_BRIDGE). */
  __playgroundStorage?: boolean;
  storage?: PreviewStorage;
}

const EMPTY_STORAGE: PreviewStorage = { local: {}, session: {}, cookies: {} };
const storageKey = (language: string) => `playground:preview-storage:v1:${language}`;

/** The preview's localStorage as last saved for this language. */
function loadPreviewStorage(language: string): PreviewStorage {
  try {
    const local = JSON.parse(window.localStorage.getItem(storageKey(language)) ?? "{}");
    if (local && typeof local === "object" && !Array.isArray(local))
      return { local, session: {}, cookies: {} };
  } catch {
    // Unreadable — start empty.
  }
  return { ...EMPTY_STORAGE, local: {} };
}

/** Keeps only string values (the page can post anything). */
function stringRecord(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) if (typeof v === "string") out[k] = v;
  return out;
}

/** Console entries longer than this are shortened, with a "Show more" button. */
const LONG_ENTRY_CHARS = 5000;

const TAB =
  "relative flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const TAB_ACTIVE = "border-border bg-editor text-foreground shadow-xs";
export const TOOL =
  "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/* ------------------------------------------------------------------ */
/* Console (web/react)                                                 */
/* ------------------------------------------------------------------ */

const LEVEL_STYLES: Record<string, string> = {
  log: "text-foreground",
  info: "text-css-accent",
  warn: "bg-warning/10 text-warning",
  error: "bg-destructive/10 text-destructive",
};
const LEVEL_ICON: Record<string, LucideIcon> = {
  log: ChevronRight,
  info: Info,
  warn: CircleAlert,
  error: CircleX,
};

/** A console message; very long ones start collapsed. */
function ConsoleMessage({ message }: { message: string }) {
  const [expanded, setExpanded] = useState(false);
  if (message.length <= LONG_ENTRY_CHARS || expanded) {
    return <span className="min-w-0 whitespace-pre-wrap break-words">{message}</span>;
  }
  return (
    <span className="min-w-0 whitespace-pre-wrap break-words">
      {message.slice(0, LONG_ENTRY_CHARS)}…{" "}
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="rounded px-1 font-sans text-[11px] font-medium text-primary underline-offset-2 hover:underline"
      >
        Show more ({(message.length - LONG_ENTRY_CHARS).toLocaleString()} characters)
      </button>
    </span>
  );
}

export function ConsoleView({
  logs,
  dropped,
}: {
  logs: ConsoleLogEntry[];
  dropped: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the newest entry on every new log.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs]);

  return (
    <div ref={ref} className="h-full overflow-auto py-1 font-mono text-[12px] leading-5">
      {logs.length === 0 && (
        <p className="px-3 py-2 font-sans text-xs text-muted-foreground">
          console.log() output and errors from your page show up here.
        </p>
      )}
      {dropped > 0 && (
        <p className="px-3 py-1 font-sans text-[11px] text-muted-foreground italic">
          {dropped.toLocaleString()} older message{dropped === 1 ? "" : "s"} hidden —
          showing the last {logs.length.toLocaleString()}.
        </p>
      )}
      {logs.map((entry) => {
        const Icon = LEVEL_ICON[entry.level] ?? ChevronRight;
        return (
          <div
            key={entry.id}
            className={cn(
              "flex items-start gap-2 border-b border-border/60 px-3 py-1",
              LEVEL_STYLES[entry.level] ?? "text-foreground",
            )}
          >
            <Icon
              className={cn(
                "mt-[3px] size-3.5 shrink-0",
                entry.level === "log" && "text-muted-foreground",
              )}
            />
            <ConsoleMessage message={entry.message} />
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Program output (JS/TS/Python/SQL)                                   */
/* ------------------------------------------------------------------ */

type OutputItem =
  | { kind: "line"; line: OutputLine }
  | { kind: "table"; table: SqlResultSet }
  /** Raw terminal text (Python): consecutive chunks flow together, so an
   * input() prompt and the typed answer share a line. */
  | { kind: "chunk"; stream: OutputLine["stream"]; text: string };

/** At most this many output items are kept; older ones are dropped (and
 * counted) so a program that prints 100,000 lines can't freeze the page. */
const MAX_OUTPUT_ITEMS = 5000;
/** A single line longer than this is cut, with a note saying how much. */
const MAX_LINE_CHARS = 10000;
/** Output arriving within this window is rendered in one go. */
const FLUSH_MS = 30;

function clipText(text: string): string {
  if (text.length <= MAX_LINE_CHARS) return text;
  const rest = text.length - MAX_LINE_CHARS;
  return `${text.slice(0, MAX_LINE_CHARS)}… [${rest.toLocaleString()} more characters]`;
}

/** Appends items to `list` in place, merging chunks from the same stream. */
function appendItems(list: OutputItem[], incoming: OutputItem[]) {
  for (const item of incoming) {
    const last = list.at(-1);
    if (item.kind === "chunk" && last?.kind === "chunk" && last.stream === item.stream) {
      list[list.length - 1] = { ...last, text: last.text + item.text };
    } else {
      list.push(item);
    }
  }
}

interface OutputState {
  items: OutputItem[];
  /** How many of the oldest items were dropped to stay under the cap. */
  dropped: number;
}

const EMPTY_OUTPUT: OutputState = { items: [], dropped: 0 };

/** Adds a batch of items, enforcing MAX_OUTPUT_ITEMS. */
function withItems(prev: OutputState, incoming: OutputItem[]): OutputState {
  const items = prev.items.slice();
  appendItems(items, incoming);
  const overflow = items.length - MAX_OUTPUT_ITEMS;
  if (overflow <= 0) return { items, dropped: prev.dropped };
  return { items: items.slice(overflow), dropped: prev.dropped + overflow };
}

type OutputBlock =
  | { kind: "table"; table: SqlResultSet }
  | {
      kind: "text";
      parts: { stream: OutputLine["stream"]; text: string }[];
      terminal: boolean;
    };

/** Lines stay separate blocks; runs of chunks become one terminal block. */
function toBlocks(items: OutputItem[]): OutputBlock[] {
  const blocks: OutputBlock[] = [];
  for (const item of items) {
    if (item.kind === "table") blocks.push(item);
    else if (item.kind === "line") {
      // Consecutive lines of one stream share a block: thousands of lines
      // become a handful of DOM nodes instead of thousands.
      const last = blocks.at(-1);
      const part = last?.kind === "text" && !last.terminal ? last.parts.at(-1) : null;
      if (part && part.stream === item.line.stream) {
        part.text += `\n${item.line.text}`;
      } else {
        blocks.push({ kind: "text", parts: [{ ...item.line }], terminal: false });
      }
    } else {
      const last = blocks.at(-1);
      if (last?.kind === "text" && last.terminal) last.parts.push({ ...item });
      else blocks.push({ kind: "text", parts: [{ ...item }], terminal: true });
    }
  }
  return blocks;
}

const STREAM_STYLES: Record<OutputLine["stream"], string> = {
  stdout: "text-foreground",
  stderr: "text-destructive",
  info: "text-success",
  system: "text-muted-foreground italic",
  stdin: "text-primary",
  warn: "text-warning",
};

/** TypeScript's type errors, as the editor's markers show them, formatted
 * like tsc ("main.ts:3:7 - error TS2322: …"). Empty when Monaco isn't
 * loaded or the project has none. */
function typeErrors(): string[] {
  const monaco = loader.__getMonacoInstance() as Monaco | null;
  if (!monaco) return [];
  const markers: editor.IMarker[] = monaco.editor.getModelMarkers({
    owner: "typescript",
  });
  return markers
    .filter((m) => m.severity === monaco.MarkerSeverity.Error)
    .sort(
      (a, b) =>
        a.resource.path.localeCompare(b.resource.path) ||
        a.startLineNumber - b.startLineNumber,
    )
    .map((m) => {
      const code = typeof m.code === "object" ? m.code?.value : m.code;
      return `${m.resource.path.replace(/^\//, "")}:${m.startLineNumber}:${m.startColumn} - error${code ? ` TS${code}` : ""}: ${m.message}`;
    });
}

/** The inline field shown where the program is waiting for input(). */
function InputPrompt({ onSubmit }: { onSubmit: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <input
      // biome-ignore lint/a11y/noAutofocus: the running program is waiting for this line.
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onSubmit(value);
        }
      }}
      spellCheck={false}
      autoComplete="off"
      aria-label="Program input — type a line and press Enter"
      className="inline-block min-w-[12ch] max-w-full rounded-sm bg-primary/10 px-0.5 align-baseline font-mono text-primary caret-primary outline-none [field-sizing:content]"
    />
  );
}

/** Rows rendered per result table; a bigger result shows a note instead of
 * building tens of thousands of DOM rows (which froze the tab). */
const MAX_TABLE_ROWS = 1000;

function ResultTable({ table }: { table: SqlResultSet }) {
  const total = table.values.length;
  const rows =
    total > MAX_TABLE_ROWS ? table.values.slice(0, MAX_TABLE_ROWS) : table.values;
  return (
    <div className="my-2 overflow-auto rounded-lg border border-border">
      <table className="w-full border-collapse font-mono text-[12px]">
        <thead>
          <tr>
            {table.columns.map((c, i) => (
              <th
                // biome-ignore lint/suspicious/noArrayIndexKey: columns can repeat.
                key={i}
                className="border-r border-b border-border bg-muted px-2.5 py-1 text-left font-semibold last:border-r-0"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity.
            <tr key={r} className="even:bg-muted/40">
              {row.map((v, c) => (
                <td
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity.
                  key={c}
                  className="border-r border-b border-border px-2.5 py-1 align-top last:border-r-0"
                >
                  {v === null ? (
                    <span className="text-muted-foreground italic">NULL</span>
                  ) : v instanceof Uint8Array ? (
                    `<blob ${v.length} bytes>`
                  ) : (
                    String(v)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-2.5 py-1 text-[11px] text-muted-foreground">
        {total > MAX_TABLE_ROWS
          ? `Showing the first ${MAX_TABLE_ROWS.toLocaleString()} of ${total.toLocaleString()} rows`
          : `${total} row${total === 1 ? "" : "s"}`}
      </p>
    </div>
  );
}

function ProgramOutput({
  items,
  dropped,
  status,
  runKeys,
  hint,
  running,
  result,
  onInput,
}: {
  items: OutputItem[];
  dropped: number;
  /** Shown instead of "Running…" (e.g. "Loading Python runtime…"). */
  status: string | null;
  /** "Ctrl + Enter", or "⌘ + Enter" on macOS. */
  runKeys: string;
  /** What to know about this runtime (its time limit, …). */
  hint: string | null;
  running: boolean;
  result: RunResult | null;
  /** Set while the program waits for input(). */
  onInput: ((value: string) => void) | null;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow new output.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [items, onInput]);

  const blocks = toBlocks(items);
  const last = blocks.at(-1);
  // The field goes right after the prompt when the output ends in terminal text.
  const inlineInput = onInput && last?.kind === "text" && last.terminal;

  return (
    <div className="flex h-full flex-col">
      <div
        ref={ref}
        className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[12.5px] leading-5"
      >
        {items.length === 0 && !running && (
          <div className="space-y-1.5 font-sans text-xs text-muted-foreground">
            <p>
              Press <span className="font-medium text-foreground">Run</span> (or {runKeys}
              ) to execute your code. Output shows up here.
            </p>
            {hint && <p className="text-[11px]">{hint}</p>}
          </div>
        )}
        {dropped > 0 && (
          <p className="mb-1 font-sans text-[11px] text-muted-foreground italic">
            {dropped.toLocaleString()} earlier output line{dropped === 1 ? "" : "s"}{" "}
            hidden — showing the last {MAX_OUTPUT_ITEMS.toLocaleString()}.
          </p>
        )}
        {blocks.map((block, i) =>
          block.kind === "table" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: output is append-only.
            <ResultTable key={i} table={block.table} />
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: output is append-only.
            <pre key={i} className="whitespace-pre-wrap break-words">
              {block.parts.map((part, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: output is append-only.
                <span key={j} className={STREAM_STYLES[part.stream]}>
                  {part.text}
                </span>
              ))}
              {inlineInput && block === last && onInput && (
                <InputPrompt onSubmit={onInput} />
              )}
            </pre>
          ),
        )}
        {onInput && !inlineInput && (
          <pre className="whitespace-pre-wrap">
            <InputPrompt onSubmit={onInput} />
          </pre>
        )}
        {running && !onInput && (
          <p className="mt-1 flex items-center gap-2 font-sans text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> {status ?? "Running…"}
          </p>
        )}
      </div>
      {result && !running && (
        <div className="flex h-7 shrink-0 items-center gap-3 border-t border-border px-3 text-[11px] text-muted-foreground">
          {result.status === "success" ? (
            <span className="flex items-center gap-1.5 text-success">
              <CircleCheck className="size-3.5" /> Finished
            </span>
          ) : result.status === "stopped" ? (
            <span className="flex items-center gap-1.5">
              <Square className="size-3" /> Stopped
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-destructive">
              <CircleX className="size-3.5" /> Error
            </span>
          )}
          {result.timeMs > 0 && <span className="tabular-nums">{result.timeMs} ms</span>}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Preview / console splitter                                          */
/* ------------------------------------------------------------------ */

const MIN_RATIO = 0.15;
const MAX_RATIO = 0.85;
const clampRatio = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

/** Horizontal drag bar between the preview (top) and the console (bottom).
 * Also splits a template's editor and terminal. */
export function SplitHandle({
  containerRef,
  ratio,
  onChange,
  label = "Resize preview and console",
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  ratio: number;
  onChange: (ratio: number) => void;
  label?: string;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> can't be focused/dragged; this is the ARIA window-splitter pattern.
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuemin={MIN_RATIO * 100}
      aria-valuemax={MAX_RATIO * 100}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      className="relative h-1.5 shrink-0 cursor-row-resize touch-none border-y border-border bg-panel outline-none transition-colors hover:bg-primary/30 focus-visible:bg-primary/40"
      onDoubleClick={() => onChange(0.6)}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          onChange(clampRatio(ratio + (e.key === "ArrowDown" ? 0.05 : -0.05)));
        }
      }}
      onPointerDown={(e) => {
        const box = containerRef.current?.getBoundingClientRect();
        if (e.button !== 0 || !box) return;
        e.preventDefault();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        document.body.style.cursor = "row-resize";
        document.body.style.userSelect = "none";
        // The preview iframe would swallow pointer events mid-drag.
        document.body.classList.add("is-resizing");
        const move = (ev: PointerEvent) =>
          onChange(clampRatio((ev.clientY - box.top) / box.height));
        const up = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
          document.body.classList.remove("is-resizing");
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Accordion section header (Preview / Console)                        */
/* ------------------------------------------------------------------ */

/** Agent-panel style header; clicking the title area opens/closes the section. */
export function SectionHeader({
  icon: Icon,
  iconClass,
  title,
  open,
  onToggle,
  controls,
  badge,
  className,
  children,
}: {
  icon: LucideIcon;
  iconClass: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  controls: string;
  badge?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-11 shrink-0 items-center gap-1 border-border bg-panel pr-1.5",
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        title={open ? `Hide ${title}` : `Show ${title}`}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-90",
          )}
        />
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md",
            iconClass,
          )}
        >
          <Icon className="size-3.5" />
        </span>
        <span className="truncate text-xs font-semibold text-foreground">{title}</span>
        {badge}
      </button>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

const seconds = (ms: number) => `${ms / 1000} seconds`;
const RUNTIME_HINTS: Partial<Record<string, string>> = {
  script: `A run stops after ${seconds(TIME_LIMITS_MS.script)}, or when you press Stop.`,
  python: `A run stops after ${seconds(TIME_LIMITS_MS.python)} (time spent waiting for input() doesn't count), or when you press Stop.`,
  sql: `Every run starts with an empty SQLite database. A query stops after ${seconds(TIME_LIMITS_MS.sql)}.`,
};

export function OutputPanel() {
  const { state, lang, actions } = usePlayground();
  const runKeys = usePlatform() === "mac" ? "⌘ + Enter" : "Ctrl + Enter";
  const isPreview = lang.runtime === "web" || lang.runtime === "react";

  // ---- preview (web / react) --------------------------------------
  const [autoRun, setAutoRun] = useState(true);
  const [srcDoc, setSrcDoc] = useState<{ html: string; key: string }>({
    html: "",
    key: "0",
  });
  const [building, setBuilding] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  /** True once the page stopped answering pings — it was removed. */
  const [hung, setHung] = useState(false);
  const heartbeat = useRef({ answered: true, missed: 0 });

  // Ping the page every second; three unanswered pings in a row (while this
  // tab is visible) mean it's stuck, e.g. in while(true){}. Removing the
  // iframe stops the loop.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new document restarts the heartbeat.
  useEffect(() => {
    setHung(false);
    if (!isPreview || !srcDoc.html) return;
    heartbeat.current = { answered: true, missed: 0 };
    let seq = 0;
    const timer = setInterval(() => {
      const hb = heartbeat.current;
      if (document.visibilityState !== "visible") return;
      hb.missed = hb.answered ? 0 : hb.missed + 1;
      if (hb.missed >= 3) {
        clearInterval(timer);
        setHung(true);
        return;
      }
      hb.answered = false;
      iframeRef.current?.contentWindow?.postMessage({ __playgroundPing: ++seq }, "*");
    }, 1000);
    return () => clearInterval(timer);
  }, [srcDoc.key]);

  /** The preview's storage, kept across rebuilds (see STORAGE_BRIDGE). */
  const previewStorage = useRef<PreviewStorage | null>(null);
  // Files as of the last load/reset — auto-run only reacts to real edits.
  const lastRunFiles = useRef(state.files);

  const pages = isPreview
    ? lang.runtime === "react" && !state.files.some((f) => /\.html?$/i.test(f.path))
      ? [lang.entry]
      : state.files.map((f) => f.path).filter((p) => /\.html?$/i.test(p))
    : [];
  pages.sort((a, b) =>
    a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b),
  );

  // The HTML page shown in the preview (a picker appears with several pages).
  const [page, setPage] = useState<string | null>(null);
  const previewPage = page && pages.includes(page) ? page : (pages[0] ?? null);

  // Preview and Console are accordion sections of this one panel. Either or
  // both can be open, but never neither: closing one opens the other.
  const [previewOpen, setPreviewOpen] = useState(true);
  const [consoleOpen, setConsoleOpen] = useState(false);
  function togglePreview() {
    if (previewOpen && !consoleOpen) setConsoleOpen(true);
    setPreviewOpen(!previewOpen);
  }
  function toggleConsole() {
    if (consoleOpen && !previewOpen) setPreviewOpen(true);
    setConsoleOpen(!consoleOpen);
  }
  /** Preview's share of the height while both sections are open. */
  const [previewRatio, setPreviewRatio] = useState(0.6);
  const splitRef = useRef<HTMLDivElement | null>(null);

  const rebuildPreview = useEffectEvent(async () => {
    if (!isPreview) return;
    actions.clearLogs();
    setBuilding(true);
    try {
      const { buildPreviewDocument } = await import("@/lib/runtimes/web");
      previewStorage.current ??= loadPreviewStorage(lang.slug);
      const isReact = lang.runtime === "react";
      const html = await buildPreviewDocument(
        state.files,
        previewPage && /\.html?$/i.test(previewPage) ? previewPage : null,
        {
          react: isReact,
          entry: lang.entry,
          storage: previewStorage.current,
        },
      );
      setSrcDoc({ html, key: `${state.runVersion}:${previewPage}` });
    } catch (err) {
      actions.addLog({ level: "error", message: String(err), timestamp: Date.now() });
    } finally {
      setBuilding(false);
    }
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: runVersion / page are the triggers.
  useEffect(() => {
    lastRunFiles.current = state.files;
    void rebuildPreview();
  }, [state.runVersion, previewPage]);

  const requestRun = useEffectEvent(() => {
    void actions.refresh();
  });

  // Debounced live preview while typing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: file contents are the trigger.
  useEffect(() => {
    if (state.files === lastRunFiles.current) return;
    if (!isPreview || !autoRun) return;
    const timer = setTimeout(requestRun, AUTO_RUN_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state.files, autoRun]);

  /** Shows the project page a preview link points to (relative to the page
   * shown now), like a browser following the link. */
  function followLink(href: string) {
    const path = href.replace(/[?#].*$/, "");
    const from =
      previewPage && /\.html?$/i.test(previewPage) ? previewPage : "index.html";
    const base = path ? resolveRelative(`${dirname(from)}/x`, path) : from;
    const target = [base, `${base}/index.html`, `${base}.html`].find((p) =>
      pages.includes(p),
    );
    if (target) {
      setPage(target);
      // Same page again: rebuild it, as a browser would reload it.
      if (target === previewPage) void actions.refresh();
      return;
    }
    actions.addLog({
      level: "warn",
      message: `The preview can't open "${href}": no page "${base}" in this project. Add the file, or link to an existing page.`,
      timestamp: Date.now(),
    });
  }

  const handleConsoleMessage = useEffectEvent(
    (event: MessageEvent<ConsoleBridgeMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.__playgroundPong) {
        heartbeat.current.answered = true;
        return;
      }
      if (data?.__playgroundStorage && data.storage) {
        const storage = {
          local: stringRecord(data.storage.local),
          session: stringRecord(data.storage.session),
          cookies: stringRecord(data.storage.cookies),
        };
        previewStorage.current = storage;
        try {
          window.localStorage.setItem(
            storageKey(lang.slug),
            JSON.stringify(storage.local),
          );
        } catch {
          // Full or disabled — it still lasts until the page is reloaded.
        }
        return;
      }
      if (data?.__playgroundNavigate && typeof data.href === "string") {
        followLink(data.href);
        return;
      }
      if (!data?.__playgroundConsole || !Array.isArray(data.entries)) return;
      const now = Date.now();
      const entries = data.entries
        .filter((e) => typeof e?.level === "string" && LOG_LEVELS.has(e.level))
        .map((e) => ({
          level: e.level as ConsoleLogEntry["level"],
          message: typeof e.message === "string" ? e.message : String(e.message),
          timestamp: now,
        }));
      if (entries.length) actions.addLogs(entries);
    },
  );

  useEffect(() => {
    const listener = (event: MessageEvent<ConsoleBridgeMessage>) =>
      handleConsoleMessage(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  // ---- programs ---------------------------------------------------
  const [output, setOutput] = useState<OutputState>(EMPTY_OUTPUT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  /** Passing status shown in place of "Running…" (e.g. runtime download). */
  const [runStatus, setRunStatus] = useState<string | null>(null);
  /** Answers the program's pending input() call, while one is waiting. */
  const [inputSubmit, setInputSubmit] = useState<((value: string) => void) | null>(null);

  // Output is queued and rendered in batches (one React update per FLUSH_MS)
  // rather than one update per printed line.
  const queue = useRef<OutputItem[]>([]);
  /** Bumped per run and on Stop; callbacks from older runs are ignored. */
  const runSeq = useRef(0);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function flushOutput() {
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    const batch = queue.current;
    if (batch.length === 0) return;
    queue.current = [];
    setOutput((prev) => withItems(prev, batch));
  }
  function enqueue(item: OutputItem) {
    queue.current.push(item);
    flushTimer.current ??= setTimeout(flushOutput, FLUSH_MS);
  }
  function clearOutput() {
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    queue.current = [];
    setOutput(EMPTY_OUTPUT);
  }

  const runProgramNow = useEffectEvent(async () => {
    if (isPreview) return;
    // Results of an earlier (stopped) run must never land in this one.
    const runId = ++runSeq.current;
    const isCurrent = () => runId === runSeq.current;
    clearOutput();
    setRunStatus(null);
    setInputSubmit(null);
    setResult(null);
    setRunning(true);
    // TypeScript runs even with type errors (like tsc's output) — but says so.
    if (lang.slug === "typescript") {
      const errors = typeErrors();
      if (errors.length) {
        enqueue({
          kind: "line",
          line: {
            stream: "warn",
            text: `⚠ ${errors.length} type error${errors.length === 1 ? "" : "s"} (the code runs anyway):\n${errors.join("\n")}`,
          },
        });
      }
    }
    try {
      const { runProgram } = await import("@/lib/runtimes");
      const res = await runProgram(lang, state.files, {
        onLine: (line) => {
          if (isCurrent())
            enqueue({ kind: "line", line: { ...line, text: clipText(line.text) } });
        },
        onTable: (table) => {
          if (isCurrent()) enqueue({ kind: "table", table });
        },
        onChunk: (stream, text) => {
          if (isCurrent()) enqueue({ kind: "chunk", stream, text });
        },
        onStatus: (text) => {
          if (isCurrent()) setRunStatus(text);
        },
        onInputRequest: (submit) => {
          if (!isCurrent()) return submit(null);
          // Show everything printed so far (the prompt) before the field.
          flushOutput();
          setInputSubmit(() => (value: string) => {
            setInputSubmit(null);
            // Echo the answer like a terminal does.
            enqueue({ kind: "chunk", stream: "stdin", text: `${value}\n` });
            submit(value);
          });
        },
      });
      if (!isCurrent()) return;
      flushOutput();
      setResult(res);
    } catch (err) {
      if (!isCurrent()) return;
      enqueue({ kind: "line", line: { stream: "stderr", text: String(err) } });
      flushOutput();
      setResult({ status: "error", timeMs: 0 });
    } finally {
      if (isCurrent()) {
        setRunStatus(null);
        setRunning(false);
        setInputSubmit(null);
      }
    }
  });

  // Only explicit runs execute programs.
  useEffect(() => {
    if (state.userRunVersion === 0) return;
    void runProgramNow();
  }, [state.userRunVersion]);

  async function stop() {
    const { stopProgram } = await import("@/lib/runtimes");
    stopProgram();
    runSeq.current++;
    enqueue({ kind: "line", line: { stream: "system", text: "Stopped." } });
    flushOutput();
    setRunning(false);
    setInputSubmit(null);
    setResult({ status: "stopped", timeMs: 0 });
  }

  // ---- render -----------------------------------------------------
  const errorCount = state.logs.filter((l) => l.level === "error").length;

  return (
    <section
      className="flex h-full min-w-0 flex-col bg-panel"
      aria-label={isPreview ? "Preview" : "Output"}
    >
      {isPreview ? (
        <div ref={splitRef} className="flex min-h-0 flex-1 flex-col">
          <SectionHeader
            icon={Globe}
            iconClass="bg-primary/12 text-primary"
            title="Preview"
            open={previewOpen}
            onToggle={togglePreview}
            controls="preview-body"
            className="border-b"
          >
            {pages.length > 1 && (
              <select
                aria-label="Page to preview"
                value={previewPage ?? ""}
                onChange={(e) => setPage(e.target.value)}
                className="h-7 max-w-32 rounded-md border border-border bg-panel px-1.5 text-[11px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {pages.map((pg) => (
                  <option key={pg} value={pg}>
                    {basename(pg)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              aria-pressed={autoRun}
              onClick={() => setAutoRun((v) => !v)}
              title={
                autoRun
                  ? "Live preview is on — updates as you type"
                  : "Live preview is off"
              }
              className={cn(
                TOOL,
                autoRun ? "text-primary" : "text-muted-foreground",
                "hover:bg-accent",
              )}
            >
              <Zap className={cn("size-3.5", autoRun && "fill-current")} />
              Live
            </button>
            <button
              type="button"
              onClick={() => void actions.refresh()}
              title={`Refresh preview (${runKeys})`}
              aria-label="Refresh preview"
              className={cn(
                TOOL,
                "w-7 justify-center px-0 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <RotateCw className={cn("size-3.5", building && "animate-spin")} />
            </button>
            <PanelMaximize id="output" />
            <PanelClose id="output" />
          </SectionHeader>

          {/* Stays mounted while collapsed, so the page keeps running and logging. */}
          <div
            id="preview-body"
            className={cn("relative min-h-0 bg-white", !previewOpen && "hidden")}
            style={{ flex: consoleOpen ? `${previewRatio} 1 0` : "1 1 0" }}
          >
            {hung ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-panel p-6 text-center">
                <CircleAlert className="size-6 text-warning" />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    The page stopped responding
                  </p>
                  <p className="mt-1 max-w-72 text-xs text-muted-foreground">
                    A script is probably stuck in an endless loop (for example while
                    (true) without a break), so the preview was stopped.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void actions.refresh()}
                  className={cn(
                    TOOL,
                    "bg-primary px-3 text-primary-foreground shadow-sm hover:bg-primary/90",
                  )}
                >
                  <RotateCw className="size-3.5" />
                  Reload preview
                </button>
              </div>
            ) : (
              <iframe
                key={srcDoc.key}
                ref={iframeRef}
                title="Live preview"
                className="absolute inset-0 size-full border-0 bg-white"
                sandbox="allow-scripts allow-modals allow-forms allow-popups"
                srcDoc={srcDoc.html}
              />
            )}
          </div>
          {previewOpen && consoleOpen && (
            <SplitHandle
              containerRef={splitRef}
              ratio={previewRatio}
              onChange={setPreviewRatio}
            />
          )}

          <SectionHeader
            icon={SquareTerminal}
            iconClass="bg-css-accent/12 text-css-accent"
            title="Console"
            open={consoleOpen}
            onToggle={toggleConsole}
            controls="console-body"
            className={cn(
              previewOpen && !consoleOpen && "border-t",
              consoleOpen && "border-b",
            )}
            badge={
              state.logs.length > 0 && (
                <span
                  className={cn(
                    "rounded-4xl px-1.5 font-mono text-[10px] tabular-nums",
                    errorCount > 0
                      ? "bg-destructive/15 text-destructive"
                      : "bg-accent text-muted-foreground",
                  )}
                >
                  {state.logs.length}
                </span>
              )
            }
          >
            <button
              type="button"
              className={cn(
                TOOL,
                "w-7 justify-center px-0 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              onClick={() => actions.clearLogs()}
              disabled={state.logs.length === 0}
              title="Clear console"
              aria-label="Clear console"
            >
              <Trash2 className="size-3.5" />
            </button>
          </SectionHeader>
          {consoleOpen && (
            <div
              id="console-body"
              data-console-pane
              className="relative min-h-0 bg-editor"
              style={{ flex: previewOpen ? `${1 - previewRatio} 1 0` : "1 1 0" }}
            >
              <div className="absolute inset-0">
                <ConsoleView logs={state.logs} dropped={state.logsDropped} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <span className={cn(TAB, TAB_ACTIVE)}>
                <SquareTerminal className="size-3.5" />
                Output
              </span>
            </div>
            {running ? (
              <button
                type="button"
                onClick={() => void stop()}
                className={cn(
                  TOOL,
                  "bg-destructive px-3 text-destructive-foreground shadow-sm hover:bg-destructive/90",
                )}
              >
                <Square className="size-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void actions.refresh()}
                title={`Run (${runKeys})`}
                className={cn(
                  TOOL,
                  "bg-primary px-3 text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90",
                )}
              >
                <Play className="size-3 fill-current" />
                Run
              </button>
            )}
            <PanelMaximize id="output" />
            <PanelClose id="output" />
          </div>
          <div className="relative min-h-0 flex-1 bg-editor">
            <div className="absolute inset-0">
              <ProgramOutput
                items={output.items}
                dropped={output.dropped}
                status={runStatus}
                runKeys={runKeys}
                hint={RUNTIME_HINTS[lang.runtime] ?? null}
                running={running}
                result={result}
                onInput={inputSubmit}
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
