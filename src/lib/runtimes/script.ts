/**
 * Runs a JavaScript / TypeScript project in a module Web Worker — like
 * running `node main.js`: console output goes to the Output tab, the run
 * lasts until pending timers, intervals and requests are done, there is no
 * DOM, and the worker can be terminated (Stop, or the time limit) without
 * freezing the page on an infinite loop.
 */
import type { ProjectFile } from "@/lib/languages";
import { CLEAN_TEXT_SOURCE } from "./console-bridge";
import { toDataUrl } from "./data-url";
import { INSPECT_SOURCE } from "./inspect";
import { TIME_LIMITS_MS } from "./limits";
import { buildModuleGraph, ModuleGraphError } from "./modules";
import { ensureStdinBridge, sendStdin } from "./stdin-bridge";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = TIME_LIMITS_MS.script;

/** Name of the runner module in stack traces (filtered out of them). */
export const RUNNER_NAME = "__runner__";

const WORKER_BOOT = (
  entryUrl: string,
  packages: [string, string][],
  runId: string,
  interactive: boolean,
) => `
// The program may replace these; the runner keeps the real ones.
const _setTimeout = setTimeout;
const _clearTimeout = clearTimeout;
const _setInterval = setInterval;
const _clearInterval = clearInterval;
const _fetch = typeof fetch === "function" ? fetch.bind(self) : null;

${CLEAN_TEXT_SOURCE}
${INSPECT_SOURCE}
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
const emit = (stream, text) => {
  batch.push({ stream, text });
  if (batch.length >= 500 || performance.now() - lastFlush > 16) flush();
  else if (!flushScheduled) { flushScheduled = true; _setTimeout(flush, 0); }
};
// console.log & co. print like Node (see inspect.ts): warnings and errors
// go to stderr, everything else to stdout.
__installConsole((level, text) => emit(level === "warn" || level === "error" ? "stderr" : "stdout", text));
const send = (stream, args) => emit(stream, __formatArgs(args));
// Like the browser, the program goes on — but the run ends as an error.
let uncaught = false;
self.addEventListener("unhandledrejection", (e) => {
  e.preventDefault();
  uncaught = true;
  emit("stderr", "Uncaught (in promise) " + __inspect(e.reason));
});

// Only the program itself is timed: not how long the page takes to show it,
// nor time spent waiting for the user to answer prompt().
const started = performance.now();
let waited = 0;
let finished = false;
const done = (ok) => {
  if (finished) return;
  finished = true;
  flush();
  postMessage({ type: "done", ok, timeMs: Math.round(performance.now() - started - waited) });
};

// prompt() / confirm() ask in the Output panel, like input() in Python: the
// question is printed, a field appears after it, and the program waits.
let inputSeq = 0;
const readLine = (question) => {
  flush();
  if (question) postMessage({ type: "chunk", stream: "stdout", text: question });
  const key = ${JSON.stringify(runId)} + ":" + inputSeq++;
  postMessage({ type: "input", key, interactive: ${interactive} });
  if (!${interactive}) return null;
  const t0 = performance.now();
  try {
    for (;;) {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", self.location.origin + "/__stdin__/?key=" + encodeURIComponent(key), false);
      xhr.send();
      if (xhr.status === 202) continue; // held too long — ask again
      return xhr.status === 200 ? xhr.responseText : null;
    }
  } catch {
    return null;
  } finally {
    waited += performance.now() - t0;
  }
};
self.prompt = (message = "", defaultValue) => {
  const answer = readLine(String(message) + " ");
  return answer === "" && defaultValue !== undefined ? String(defaultValue) : answer;
};
self.confirm = (message = "") => /^\\s*y/i.test(readLine(String(message) + " (y/n) ") || "");
self.alert = (message = "") => emit("stdout", String(message));

// Like Node, the program runs until nothing is left to wait for: timers,
// intervals and network requests keep it alive after the top-level code.
const timers = new Set();
const intervals = new Set();
let inflight = 0;
let mainDone = false;
const idle = () => timers.size === 0 && intervals.size === 0 && inflight === 0;
const check = () => {
  if (!mainDone || finished || !idle()) return;
  // Let pending promise callbacks (and rejection reports, which arrive in a
  // task of their own) run first; finish if nothing new started.
  _setTimeout(() => _setTimeout(() => { if (idle()) done(!uncaught); }, 0), 0);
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

export async function runScript(
  files: ProjectFile[],
  entry: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  stopScript();
  let entryUrl: string;
  const packages = new Map<string, string>();
  try {
    entryUrl = buildModuleGraph(files, entry, { jsx: false, packages });
  } catch (err) {
    handlers.onLine({
      stream: "stderr",
      text: err instanceof ModuleGraphError ? err.message : String(err),
    });
    return { status: "error", timeMs: 0 };
  }

  // prompt() blocks on the stdin service worker, which must control the page
  // before the worker starts (see stdin-bridge.ts).
  const interactive = await ensureStdinBridge();
  const started = performance.now();
  const runId = Math.random().toString(36).slice(2);
  const boot = toDataUrl(
    "text/javascript",
    WORKER_BOOT(entryUrl, [...packages], runId, interactive),
    RUNNER_NAME,
  );
  const worker = new Worker("/workers/js.mjs", { type: "module" });

  return new Promise<RunResult>((resolve) => {
    let settled = false;
    /** The top-level code finished; timers or requests keep it running. */
    let waiting = false;
    /** The prompt() call waiting for a line, if any. */
    let pendingInputKey: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (status: RunResult["status"], timeMs?: number) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      worker.terminate();
      // Release the service worker's held request for a prompt() in progress.
      if (pendingInputKey) void sendStdin(pendingInputKey, null);
      if (stopCurrent === stop) stopCurrent = null;
      resolve({ status, timeMs: timeMs ?? Math.round(performance.now() - started) });
    };
    const stop = () => finish("stopped");
    stopCurrent = stop;
    const armTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        handlers.onLine({
          stream: "system",
          text: waiting
            ? `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded while timers or requests were still pending (a setInterval runs until clearInterval stops it).`
            : `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded.`,
        });
        finish("stopped");
      }, TIME_LIMIT_MS);
    };
    armTimer();
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg?.type === "lines") for (const line of msg.lines) handlers.onLine(line);
      else if (msg?.type === "chunk") {
        if (handlers.onChunk) handlers.onChunk(msg.stream, msg.text);
        else handlers.onLine({ stream: msg.stream, text: msg.text });
      } else if (msg?.type === "input") {
        if (!msg.interactive) {
          handlers.onLine({
            stream: "system",
            text: "This browser can't pause for prompt() here, so it returns null.",
          });
          return;
        }
        // Waiting for the user doesn't count against the time limit.
        if (timer) clearTimeout(timer);
        pendingInputKey = msg.key;
        const submit = (value: string | null) => {
          if (pendingInputKey !== msg.key) return;
          pendingInputKey = null;
          armTimer();
          void sendStdin(msg.key, value);
        };
        if (handlers.onInputRequest) handlers.onInputRequest(submit);
        else submit(null);
      } else if (msg?.type === "waiting") waiting = true;
      else if (msg?.type === "done") finish(msg.ok ? "success" : "error", msg.timeMs);
    };
    worker.onerror = (e) => {
      handlers.onLine({ stream: "stderr", text: e.message || "Script failed to start." });
      finish("error");
    };
    worker.postMessage({ boot });
  });
}
