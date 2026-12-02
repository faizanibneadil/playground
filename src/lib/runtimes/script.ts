/**
 * Runs a JavaScript / TypeScript project in a module Web Worker — like
 * running `node main.js`: console output goes to the Output tab, the run
 * lasts until pending timers, intervals and requests are done, there is no
 * DOM, and the worker can be terminated (Stop, or the time limit) without
 * freezing the page on an infinite loop.
 */
import type { ProjectFile } from "@/lib/languages";
import { CLEAN_TEXT_SOURCE } from "./console-bridge";
import { buildModuleGraph, ModuleGraphError } from "./modules";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = 15000;

const WORKER_BOOT = (entryUrl: string, packages: [string, string][]) => `
// The program may replace these; the runner keeps the real ones.
const _setTimeout = setTimeout;
const _clearTimeout = clearTimeout;
const _setInterval = setInterval;
const _clearInterval = clearInterval;
const _fetch = typeof fetch === "function" ? fetch.bind(self) : null;

${CLEAN_TEXT_SOURCE}
// An error as the student should see it: their files and lines only — no
// frames from this runner (a blob: URL) and no data: URLs.
const errorText = (e) => {
  const text = e.stack || (e.name + ": " + e.message);
  return __cleanText(text.split("\\n").filter((l) => !/^\\s*at .*blob:/.test(l)).join("\\n"));
};
const fmt = (a) => {
  if (typeof a === "string") return a;
  if (a instanceof Error) return errorText(a);
  try { return JSON.stringify(a, (k, v) => typeof v === "bigint" ? v + "n" : v, 2) ?? String(a); }
  catch { return String(a); }
};
// Lines are sent in batches: one postMessage per console.log would flood the
// page with tens of thousands of messages. A line printed after a quiet spell
// (16 ms) goes out at once — so "start" shows even if a long synchronous loop
// follows — while bursts wait until the batch is big or the event loop is free.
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
  else if (!flushScheduled) { flushScheduled = true; _setTimeout(flush, 0); }
};
console.log = console.info = console.debug = (...a) => send("stdout", a);
console.warn = console.error = (...a) => send("stderr", a);
self.addEventListener("unhandledrejection", (e) => send("stderr", ["Uncaught (in promise) " + fmt(e.reason)]));

// Only the program itself is timed, not how long the page takes to show it.
const started = performance.now();
let finished = false;
const done = (ok) => {
  if (finished) return;
  finished = true;
  flush();
  postMessage({ type: "done", ok, timeMs: Math.round(performance.now() - started) });
};

// Like Node, the program runs until nothing is left to wait for: timers,
// intervals and network requests keep it alive after the top-level code.
const timers = new Set();
const intervals = new Set();
let inflight = 0;
let mainDone = false;
const idle = () => timers.size === 0 && intervals.size === 0 && inflight === 0;
const check = () => {
  if (!mainDone || finished || !idle()) return;
  // Let pending promise callbacks run first; finish if nothing new started.
  _setTimeout(() => { if (idle()) done(true); }, 0);
};
const crash = (err) => {
  send("stderr", [err]);
  done(false);
};
const callback = (fn, args) => {
  try {
    if (typeof fn === "function") fn(...args);
  } catch (err) {
    crash(err);
  }
};
self.setTimeout = (fn, ms, ...args) => {
  const id = _setTimeout(() => {
    timers.delete(id);
    callback(fn, args);
    check();
  }, ms);
  timers.add(id);
  return id;
};
self.clearTimeout = (id) => {
  _clearTimeout(id);
  if (timers.delete(id)) check();
};
self.setInterval = (fn, ms, ...args) => {
  const id = _setInterval(() => callback(fn, args), ms);
  intervals.add(id);
  return id;
};
self.clearInterval = (id) => {
  _clearInterval(id);
  if (intervals.delete(id)) check();
};
const track = (promise) => {
  inflight++;
  const settle = () => { inflight--; check(); };
  promise.then(settle, settle);
  return promise;
};
if (_fetch) self.fetch = (...a) => track(_fetch(...a));
for (const m of ["json", "text", "blob", "arrayBuffer", "formData", "bytes"]) {
  const original = Response.prototype[m];
  if (original) Response.prototype[m] = function (...a) { return track(original.apply(this, a)); };
}

// npm packages (via esm.sh) this program imports: [url, name].
const PACKAGES = ${JSON.stringify(packages)};
/** A module that failed to download is usually an npm package that
 * doesn't exist (or no network) — say which, instead of the browser's
 * "Failed to fetch dynamically imported module". */
const explainImportFailure = async (e) => {
  if (!/dynamically imported module|Importing a module script failed/i.test(String(e && e.message))) return null;
  const problems = [];
  for (const [url, name] of PACKAGES) {
    try {
      const res = await _fetch(url);
      if (res.status === 404) problems.push('Package "' + name + '" was not found on npm. Check the spelling of its name.');
      else if (!res.ok) problems.push('Package "' + name + '" could not be loaded (HTTP ' + res.status + ').');
    } catch {
      problems.push('Package "' + name + '" could not be downloaded. Are you online?');
    }
  }
  return problems.length ? "Error: " + problems.join("\\n") : null;
};

try {
  await import(${JSON.stringify(entryUrl)});
  mainDone = true;
  if (!idle()) postMessage({ type: "waiting" });
  check();
} catch (e) {
  const explained = await explainImportFailure(e);
  if (explained) {
    send("stderr", [explained]);
    done(false);
  } else crash(e);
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
  const packages = new Map<string, string>();
  try {
    entryUrl = buildModuleGraph(files, entry, { jsx: false, packages });
  } catch (err) {
    handlers.onLine({
      stream: "stderr",
      text: err instanceof ModuleGraphError ? err.message : String(err),
    });
    return Promise.resolve({ status: "error", timeMs: 0 });
  }

  const blob = new Blob([WORKER_BOOT(entryUrl, [...packages])], {
    type: "text/javascript",
  });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url, { type: "module" });

  return new Promise<RunResult>((resolve) => {
    let settled = false;
    /** The top-level code finished; timers or requests keep it running. */
    let waiting = false;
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
        text: waiting
          ? `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded while timers or requests were still pending (a setInterval runs until clearInterval stops it).`
          : `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded.`,
      });
      finish("stopped");
    }, TIME_LIMIT_MS);
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg?.type === "lines") for (const line of msg.lines) handlers.onLine(line);
      else if (msg?.type === "waiting") waiting = true;
      else if (msg?.type === "done") finish(msg.ok ? "success" : "error", msg.timeMs);
    };
    worker.onerror = (e) => {
      handlers.onLine({ stream: "stderr", text: e.message || "Script failed to start." });
      finish("error");
    };
  });
}
