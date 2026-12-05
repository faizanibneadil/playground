/**
 * Python via Pyodide (CPython compiled to WebAssembly), self-hosted under
 * /runtimes/pyodide. Runs in a dedicated Web Worker that is kept warm between
 * runs; it is terminated (and recreated next time) on Stop or time-out.
 *
 * - every project file is written to the virtual filesystem, so
 *   `import helpers` and open("data.txt") work
 * - input() is interactive: the program pauses, the Output panel shows an
 *   input field after the prompt, and the typed line is handed back through
 *   the stdin service worker (public/stdin-sw.js) — like a real terminal
 * - the worker itself lives in public/workers/python.mjs
 * - third-party packages (numpy, pandas, …) are fetched on demand from the
 *   Pyodide CDN when imported
 */
import type { ProjectFile } from "@/lib/languages";
import { TIME_LIMITS_MS } from "./limits";
import { ensureStdinBridge, sendStdin } from "./stdin-bridge";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = TIME_LIMITS_MS.python;
const PYODIDE_VERSION = "314.0.8";

let worker: Worker | null = null;
/** Whether the current worker started under the stdin service worker. */
let workerInteractive = false;
/** The input() call currently waiting for a line, if any. */
let pendingInputKey: string | null = null;
/** Settles the run in progress as "stopped" and clears its time limit. */
let stopCurrent: (() => void) | null = null;

function getWorker(interactive: boolean): Worker {
  // A worker started before the service worker took over isn't controlled
  // by it — start a fresh one once it is.
  if (worker && interactive && !workerInteractive) stopPython();
  if (!worker) {
    worker = new Worker("/workers/python.mjs", { type: "module" });
    workerInteractive = interactive;
  }
  return worker;
}

export function stopPython() {
  const stop = stopCurrent;
  stopCurrent = null;
  stop?.();
  worker?.terminate();
  worker = null;
  if (pendingInputKey) void sendStdin(pendingInputKey, null);
  pendingInputKey = null;
}

export async function runPython(
  files: ProjectFile[],
  entry: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  const interactive = await ensureStdinBridge();
  const w = getWorker(interactive);
  let started = performance.now();
  const runId = Math.random().toString(36).slice(2);

  return new Promise<RunResult>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    let waited = 0;
    let waitStart: number | null = null;
    const finish = (status: RunResult["status"]) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      if (stopCurrent === stop) stopCurrent = null;
      w.onmessage = null;
      w.onerror = null;
      handlers.onStatus?.(null);
      // Time spent waiting for the user to answer input() isn't run time.
      const waiting = waitStart === null ? 0 : performance.now() - waitStart;
      resolve({
        status,
        timeMs: Math.max(0, Math.round(performance.now() - started - waited - waiting)),
      });
    };
    const stop = () => finish("stopped");
    stopCurrent = stop;
    const armTimer = () => {
      if (timer) clearTimeout(timer);
      if (settled) return;
      timer = setTimeout(() => {
        handlers.onLine({
          stream: "system",
          text: `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded.`,
        });
        finish("stopped");
        stopPython();
      }, TIME_LIMIT_MS);
    };
    armTimer();
    w.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg?.type === "line") {
        // The one-off download note is a status, not program output.
        if (
          msg.stream === "system" &&
          /^Loading Python runtime/.test(msg.text) &&
          handlers.onStatus
        )
          handlers.onStatus(msg.text);
        else handlers.onLine({ stream: msg.stream, text: msg.text });
      } else if (msg?.type === "chunk") {
        if (handlers.onChunk) handlers.onChunk(msg.stream, msg.text);
        else handlers.onLine({ stream: msg.stream, text: msg.text });
      } else if (msg?.type === "input") {
        if (!msg.interactive) {
          handlers.onLine({
            stream: "system",
            text: "This browser can't pause for input() here, so it reads end-of-input.",
          });
          return;
        }
        // Waiting for the user doesn't count against the time limit.
        if (timer) clearTimeout(timer);
        pendingInputKey = msg.key;
        waitStart = performance.now();
        const submit = (value: string | null) => {
          if (pendingInputKey !== msg.key) return;
          pendingInputKey = null;
          if (waitStart !== null) waited += performance.now() - waitStart;
          waitStart = null;
          armTimer();
          void sendStdin(msg.key, value);
        };
        if (handlers.onInputRequest) handlers.onInputRequest(submit);
        else submit(null);
      } else if (msg?.type === "ready") {
        // Don't count the one-off runtime download against the program.
        started = performance.now();
        handlers.onStatus?.(null);
        if (timer) clearTimeout(timer);
        armTimer();
      } else if (msg?.type === "done") finish(msg.ok ? "success" : "error");
    };
    w.onerror = (e) => {
      handlers.onLine({
        stream: "stderr",
        text: e.message || "Python runtime failed to load.",
      });
      finish("error");
      stopPython();
    };
    w.postMessage({
      files,
      entry,
      runId,
      interactive,
      indexURL: `${window.location.origin}/runtimes/pyodide/`,
      packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
    });
  });
}
