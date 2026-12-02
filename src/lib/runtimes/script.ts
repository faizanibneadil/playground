/**
 * Runs a JavaScript / TypeScript project in a module Web Worker — like
 * running `node main.js`: console output goes to the Output tab, there is no
 * DOM, and the worker can be terminated (Stop, or the time limit) without
 * freezing the page on an infinite loop.
 */
import type { ProjectFile } from "@/lib/languages";
import { buildModuleGraph, ModuleGraphError } from "./modules";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = 15000;

const WORKER_BOOT = (entryUrl: string) => `
const fmt = (a) => {
  if (typeof a === "string") return a;
  if (a instanceof Error) return a.stack || (a.name + ": " + a.message);
  try { return JSON.stringify(a, (k, v) => typeof v === "bigint" ? v + "n" : v, 2) ?? String(a); }
  catch { return String(a); }
};
// Lines are sent in batches: one postMessage per console.log would flood the
// page with tens of thousands of messages. A batch goes out when it is big,
// when the last one went out over 16 ms ago (so a long synchronous loop still
// streams), or once the event loop is free again.
// A line printed after a quiet spell goes out at once — so "start" shows
// even if a long synchronous loop follows — and bursts are batched.
let batch = [];
let lastFlush = -Infinity;
let flushScheduled = false;
const flush = () => {
  flushScheduled = false;
  lastFlush = performance.now();
  if (batch.length === 0) return;
  postMessage({ type: "lines", lines: batch });
  batch = [];
};
const send = (stream, args) => {
  batch.push({ stream, text: Array.from(args).map(fmt).join(" ") });
  if (batch.length >= 500 || performance.now() - lastFlush > 16) flush();
  else if (!flushScheduled) { flushScheduled = true; setTimeout(flush, 0); }
};
console.log = console.info = console.debug = (...a) => send("stdout", a);
console.warn = console.error = (...a) => send("stderr", a);
self.addEventListener("unhandledrejection", (e) => send("stderr", ["Uncaught (in promise) " + fmt(e.reason)]));
// Only the program itself is timed, not how long the page takes to show it.
const started = performance.now();
const done = (ok) => {
  flush();
  postMessage({ type: "done", ok, timeMs: Math.round(performance.now() - started) });
};
try {
  await import(${JSON.stringify(entryUrl)});
  done(true);
} catch (e) {
  send("stderr", [e]);
  done(false);
}
`;

/** Ends the run in progress as "stopped" (terminates its worker, clears its
 * time limit), so a stopped run can't time out later and hit the next run. */
let stopCurrent: (() => void) | null = null;

export function stopScript() {
  stopCurrent?.();
}

export function runScript(
  files: ProjectFile[],
  entry: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  stopScript();
  const started = performance.now();
  let entryUrl: string;
  try {
    entryUrl = buildModuleGraph(files, entry, { jsx: false });
  } catch (err) {
    handlers.onLine({
      stream: "stderr",
      text: err instanceof ModuleGraphError ? err.message : String(err),
    });
    return Promise.resolve({ status: "error", timeMs: 0 });
  }

  const blob = new Blob([WORKER_BOOT(entryUrl)], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url, { type: "module" });

  return new Promise<RunResult>((resolve) => {
    let settled = false;
    const finish = (status: RunResult["status"], timeMs?: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      if (stopCurrent === stop) stopCurrent = null;
      resolve({ status, timeMs: timeMs ?? Math.round(performance.now() - started) });
    };
    const stop = () => finish("stopped");
    stopCurrent = stop;
    const timer = setTimeout(() => {
      handlers.onLine({
        stream: "system",
        text: `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded.`,
      });
      finish("stopped");
    }, TIME_LIMIT_MS);
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg?.type === "lines") for (const line of msg.lines) handlers.onLine(line);
      else if (msg?.type === "done") finish(msg.ok ? "success" : "error", msg.timeMs);
    };
    worker.onerror = (e) => {
      handlers.onLine({ stream: "stderr", text: e.message || "Script failed to start." });
      finish("error");
    };
  });
}
