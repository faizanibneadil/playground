"use client";

import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  Globe,
  Info,
  Keyboard,
  Loader2,
  type LucideIcon,
  Play,
  RotateCw,
  Square,
  SquareTerminal,
  Trash2,
  Zap,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type ConsoleLogEntry, usePlayground } from "@/context/playground-context";
import { basename } from "@/lib/project-files";
import type { OutputLine, RunResult, SqlResultSet } from "@/lib/runtimes/types";
import { cn } from "@/lib/utils";
import { PanelClose } from "./PanelClose";

const AUTO_RUN_DEBOUNCE_MS = 500;
const LOG_LEVELS: ReadonlySet<string> = new Set(["log", "info", "warn", "error"]);

interface ConsoleBridgeMessage {
  __playgroundConsole?: boolean;
  level?: string;
  message?: unknown;
}

const TAB =
  "relative flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const TAB_ACTIVE = "border-border bg-editor text-foreground shadow-xs";
const TAB_IDLE =
  "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground";
const TOOL =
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

function ConsoleView({ logs }: { logs: ConsoleLogEntry[] }) {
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
            <span className="min-w-0 whitespace-pre-wrap break-words">
              {entry.message}
            </span>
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
  | { kind: "table"; table: SqlResultSet };

const STREAM_STYLES: Record<OutputLine["stream"], string> = {
  stdout: "text-foreground",
  stderr: "text-destructive",
  info: "text-success",
  system: "text-muted-foreground italic",
};

function ResultTable({ table }: { table: SqlResultSet }) {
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
          {table.values.map((row, r) => (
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
        {table.values.length} row{table.values.length === 1 ? "" : "s"}
      </p>
    </div>
  );
}

function ProgramOutput({
  items,
  running,
  result,
}: {
  items: OutputItem[];
  running: boolean;
  result: RunResult | null;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow new output.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [items]);

  return (
    <div className="flex h-full flex-col">
      <div
        ref={ref}
        className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[12.5px] leading-5"
      >
        {items.length === 0 && !running && (
          <p className="font-sans text-xs text-muted-foreground">
            Press <span className="font-medium text-foreground">Run</span> (or Ctrl +
            Enter) to execute your code. Output shows up here.
          </p>
        )}
        {items.map((item, i) =>
          item.kind === "table" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: output is append-only.
            <ResultTable key={i} table={item.table} />
          ) : (
            <pre
              // biome-ignore lint/suspicious/noArrayIndexKey: output is append-only.
              key={i}
              className={cn(
                "whitespace-pre-wrap break-words",
                STREAM_STYLES[item.line.stream],
              )}
            >
              {item.line.text}
            </pre>
          ),
        )}
        {running && (
          <p className="mt-1 flex items-center gap-2 font-sans text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Running…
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
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export function OutputPanel() {
  const { state, lang, actions } = usePlayground();
  const isPreview = lang.runtime === "web" || lang.runtime === "react";
  // Only Python programs read stdin (input()); JS/TS/SQL have no use for it.
  const takesInput = lang.runtime === "python";

  // ---- preview (web / react) --------------------------------------
  const [autoRun, setAutoRun] = useState(true);
  const [srcDoc, setSrcDoc] = useState<{ html: string; key: string }>({
    html: "",
    key: "0",
  });
  const [building, setBuilding] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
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

  const [tab, setTab] = useState<string>(isPreview ? (pages[0] ?? "console") : "output");
  const activeTab =
    tab === "console" ||
    tab === "output" ||
    (tab === "input" && takesInput) ||
    pages.includes(tab)
      ? tab
      : (pages[0] ?? (isPreview ? "console" : "output"));
  const previewPage = pages.includes(activeTab) ? activeTab : (pages[0] ?? null);

  const rebuildPreview = useEffectEvent(async () => {
    if (!isPreview) return;
    actions.clearLogs();
    setBuilding(true);
    try {
      const { buildPreviewDocument } = await import("@/lib/runtimes/web");
      const isReact = lang.runtime === "react";
      const html = await buildPreviewDocument(
        state.files,
        previewPage && /\.html?$/i.test(previewPage) ? previewPage : null,
        { react: isReact, entry: lang.entry },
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

  const handleConsoleMessage = useEffectEvent(
    (event: MessageEvent<ConsoleBridgeMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data?.__playgroundConsole) return;
      if (typeof data.level !== "string" || !LOG_LEVELS.has(data.level)) return;
      actions.addLog({
        level: data.level as ConsoleLogEntry["level"],
        message: typeof data.message === "string" ? data.message : String(data.message),
        timestamp: Date.now(),
      });
    },
  );

  useEffect(() => {
    const listener = (event: MessageEvent<ConsoleBridgeMessage>) =>
      handleConsoleMessage(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  // ---- programs ---------------------------------------------------
  const [items, setItems] = useState<OutputItem[]>([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const runProgramNow = useEffectEvent(async () => {
    if (isPreview) return;
    setTab((t) => (t === "input" ? "output" : t));
    setItems([]);
    setResult(null);
    setRunning(true);
    try {
      const { runProgram } = await import("@/lib/runtimes");
      const res = await runProgram(lang, state.files, state.stdin, {
        onLine: (line) => setItems((prev) => [...prev, { kind: "line", line }]),
        onTable: (table) => setItems((prev) => [...prev, { kind: "table", table }]),
      });
      setResult(res);
    } catch (err) {
      setItems((prev) => [
        ...prev,
        { kind: "line", line: { stream: "stderr", text: String(err) } },
      ]);
      setResult({ status: "error", timeMs: 0 });
    } finally {
      setRunning(false);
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
    setRunning(false);
    setResult({ status: "stopped", timeMs: 0 });
  }

  // ---- render -----------------------------------------------------
  const errorCount = state.logs.filter((l) => l.level === "error").length;

  return (
    <section className="flex h-full min-w-0 flex-col bg-panel" aria-label="Output">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-1.5">
        <div
          role="tablist"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
        >
          {isPreview ? (
            <>
              {pages.map((page) => (
                <button
                  key={page}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === page}
                  title={page}
                  onClick={() => setTab(page)}
                  className={cn(TAB, activeTab === page ? TAB_ACTIVE : TAB_IDLE)}
                >
                  <Globe className="size-3.5" />
                  {lang.runtime === "react" && !/\.html?$/i.test(page)
                    ? "Preview"
                    : basename(page)}
                </button>
              ))}
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "console"}
                onClick={() => setTab("console")}
                className={cn(TAB, activeTab === "console" ? TAB_ACTIVE : TAB_IDLE)}
              >
                <SquareTerminal className="size-3.5" />
                Console
                {state.logs.length > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 font-mono text-[10px] tabular-nums",
                      errorCount > 0 ? "bg-destructive/15 text-destructive" : "bg-accent",
                    )}
                  >
                    {state.logs.length}
                  </span>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "output"}
                onClick={() => setTab("output")}
                className={cn(TAB, activeTab === "output" ? TAB_ACTIVE : TAB_IDLE)}
              >
                <SquareTerminal className="size-3.5" />
                Output
              </button>
              {takesInput && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "input"}
                  onClick={() => setTab("input")}
                  className={cn(TAB, activeTab === "input" ? TAB_ACTIVE : TAB_IDLE)}
                >
                  <Keyboard className="size-3.5" />
                  Input
                  {state.stdin.trim() && (
                    <span className="size-1.5 rounded-full bg-primary" />
                  )}
                </button>
              )}
            </>
          )}
        </div>

        {isPreview ? (
          <>
            {activeTab === "console" && (
              <button
                type="button"
                className={cn(
                  TOOL,
                  "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                onClick={() => actions.clearLogs()}
                disabled={state.logs.length === 0}
                title="Clear console"
              >
                <Trash2 className="size-3.5" />
              </button>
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
              title="Refresh preview (Ctrl+Enter)"
              aria-label="Refresh preview"
              className={cn(
                TOOL,
                "w-7 justify-center px-0 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <RotateCw className={cn("size-3.5", building && "animate-spin")} />
            </button>
          </>
        ) : running ? (
          <button
            type="button"
            onClick={() => void stop()}
            className={cn(
              TOOL,
              "bg-destructive px-3 text-white shadow-sm hover:bg-destructive/90",
            )}
          >
            <Square className="size-3 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void actions.refresh()}
            title="Run (Ctrl+Enter)"
            className={cn(
              TOOL,
              "bg-primary px-3 text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90",
            )}
          >
            <Play className="size-3 fill-current" />
            Run
          </button>
        )}
        <PanelClose id="output" />
      </div>

      <div className="relative min-h-0 flex-1 bg-editor">
        {isPreview && (
          <div
            className={cn(
              "absolute inset-0 bg-white",
              activeTab === "console" && "hidden",
            )}
          >
            <iframe
              key={srcDoc.key}
              ref={iframeRef}
              title="Live preview"
              className="absolute inset-0 size-full border-0 bg-white"
              sandbox="allow-scripts allow-modals allow-forms allow-popups"
              srcDoc={srcDoc.html}
            />
          </div>
        )}
        {isPreview && activeTab === "console" && (
          <div className="absolute inset-0">
            <ConsoleView logs={state.logs} />
          </div>
        )}
        {!isPreview && activeTab === "output" && (
          <div className="absolute inset-0">
            <ProgramOutput items={items} running={running} result={result} />
          </div>
        )}
        {takesInput && activeTab === "input" && (
          <div className="absolute inset-0 flex flex-col">
            <div className="border-b border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">
                Input for your program (stdin)
              </p>
              <p>
                When your code calls <code>input()</code>, it reads the lines you type
                here — one line per <code>input()</code> — when you press Run.
              </p>
            </div>
            <textarea
              value={state.stdin}
              onChange={(e) => actions.setStdin(e.target.value)}
              spellCheck={false}
              placeholder={"Ayesha\n42"}
              aria-label="Program input"
              className="min-h-0 flex-1 resize-none bg-editor px-3 py-2 font-mono text-[12.5px] leading-5 text-foreground outline-none placeholder:text-muted-foreground/50"
            />
          </div>
        )}
      </div>
    </section>
  );
}
