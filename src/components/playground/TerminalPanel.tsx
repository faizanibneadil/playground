"use client";

import { loader, type Monaco } from "@monaco-editor/react";
import { CircleCheck, CircleX, Loader2, Square } from "lucide-react";
import type { editor } from "monaco-editor";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePlayground } from "@/context/playground-context";
import { TIME_LIMITS_MS } from "@/lib/runtimes/limits";
import type { OutputLine, RunResult, SqlResultSet } from "@/lib/runtimes/types";
import { usePlatform } from "@/lib/shortcuts";
import { PanelHeader } from "./PanelHeader";
import { useWorkspace } from "./workspace";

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
  stdin: "text-link",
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
      className="inline-block min-w-[12ch] max-w-full rounded-sm bg-primary/10 px-0.5 align-baseline font-mono text-link caret-primary outline-none [field-sizing:content]"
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
      <table className="w-full border-collapse font-mono text-[13px]">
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
      <p className="border-t border-border px-2.5 py-1 text-xs text-muted-foreground">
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
        className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[13px] leading-5"
      >
        {items.length === 0 && !running && (
          <div className="space-y-1.5 font-sans text-[13px] text-muted-foreground">
            <p>
              Press <span className="font-medium text-foreground">Run</span> (or {runKeys}
              ) to execute your code. Its output shows up here.
            </p>
            {hint && <p className="text-xs">{hint}</p>}
          </div>
        )}
        {dropped > 0 && (
          <p className="mb-1 font-sans text-xs text-muted-foreground italic">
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
          <p className="mt-1 flex items-center gap-2 font-sans text-[13px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> {status ?? "Running…"}
          </p>
        )}
      </div>
      {result && !running && (
        <div className="flex h-7 shrink-0 items-center gap-3 border-t border-border px-3 text-xs text-muted-foreground">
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

const seconds = (ms: number) => `${ms / 1000} seconds`;
const RUNTIME_HINTS: Partial<Record<string, string>> = {
  script: `A run stops after ${seconds(TIME_LIMITS_MS.script)}, or when you press Stop.`,
  python: `A run stops after ${seconds(TIME_LIMITS_MS.python)} (time spent waiting for input() doesn't count), or when you press Stop.`,
  sql: `Every run starts with an empty SQLite database. A query stops after ${seconds(TIME_LIMITS_MS.sql)}.`,
};

/** Programs run, print and ask for input here. Web pages run in the preview,
 * and there is no shell behind the terminal yet. */
export function TerminalPanel() {
  const { lang } = usePlayground();
  const isWeb = lang.runtime === "web" || lang.runtime === "react";
  return (
    <section className="flex h-full min-w-0 flex-col" aria-label="Terminal">
      <PanelHeader id="terminal" />
      <div className="min-h-0 flex-1">{isWeb ? <NoShell /> : <ProgramRunner />}</div>
    </section>
  );
}

function NoShell() {
  return (
    <div className="h-full overflow-auto p-3 text-[13px] leading-relaxed text-muted-foreground">
      <p className="font-mono">
        <span className="text-link">$</span> coming soon
      </p>
      <p className="mt-1.5 max-w-[48ch]">
        You can place and resize this panel now. Commands will work once the terminal is
        added.
      </p>
    </div>
  );
}

function ProgramRunner() {
  const { state, lang } = usePlayground();
  const runKeys = usePlatform() === "mac" ? "⌘ + Enter" : "Ctrl + Enter";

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

  // Run / Stop lives in the top bar; it follows this panel's program.
  const { setRunner } = useWorkspace();
  const onStop = useEffectEvent(() => void stop());
  useEffect(() => {
    setRunner(running ? { running, stop: () => onStop() } : null);
  }, [running, setRunner]);

  return (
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
  );
}
