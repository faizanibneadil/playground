/**
 * Python via Pyodide (CPython compiled to WebAssembly), self-hosted under
 * /runtimes/pyodide. Runs in a dedicated Web Worker that is kept warm between
 * runs; it is terminated (and recreated next time) on Stop or time-out.
 *
 * - every project file is written to the virtual filesystem, so
 *   `import helpers` and open("data.txt") work
 * - input() reads lines from the Input tab
 * - third-party packages (numpy, pandas, …) are fetched on demand from the
 *   Pyodide CDN when imported
 */
import type { ProjectFile } from "@/lib/languages";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = 60000;
const PYODIDE_VERSION = "314.0.8";

const WORKER_SOURCE = (origin: string) => `
import { loadPyodide } from "${origin}/runtimes/pyodide/pyodide.mjs";
let pyodidePromise = null;
const PROJECT = "/home/pyodide/project";

function getPyodide() {
  pyodidePromise ??= loadPyodide({
    indexURL: "${origin}/runtimes/pyodide/",
    packageBaseUrl: "https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/",
  });
  return pyodidePromise;
}

function rmrf(fs, path) {
  if (!fs.analyzePath(path).exists) return;
  for (const name of fs.readdir(path)) {
    if (name === "." || name === "..") continue;
    const p = path + "/" + name;
    if (fs.isDir(fs.stat(p).mode)) rmrf(fs, p); else fs.unlink(p);
  }
  fs.rmdir(path);
}

self.onmessage = async (e) => {
  const { files, entry, stdin } = e.data;
  const line = (stream, text) => postMessage({ type: "line", stream, text });
  try {
    const firstLoad = pyodidePromise === null;
    if (firstLoad) line("system", "Loading Python runtime…");
    const py = await getPyodide();
    if (firstLoad) postMessage({ type: "ready" });

    const fs = py.FS;
    rmrf(fs, PROJECT);
    fs.mkdirTree(PROJECT);
    for (const f of files) {
      const dir = (PROJECT + "/" + f.path).replace(/\\/[^/]*$/, "");
      fs.mkdirTree(dir);
      fs.writeFile(PROJECT + "/" + f.path, f.content);
    }

    const inputs = stdin.length ? stdin.replace(/\\r/g, "").split("\\n") : [];
    py.setStdin({ stdin: () => (inputs.length ? inputs.shift() : undefined), autoEOF: true });
    py.setStdout({ batched: (s) => line("stdout", s) });
    py.setStderr({ batched: (s) => line("stderr", s) });

    const code = files.find((f) => f.path === entry)?.content ?? "";
    try {
      await py.loadPackagesFromImports(code, {
        messageCallback: (m) => line("system", m),
        errorCallback: (m) => line("stderr", m),
      });
    } catch (err) {
      line("stderr", "Could not download a package: " + (err && err.message ? err.message : JSON.stringify(err)));
    }

    py.globals.set("__entry__", PROJECT + "/" + entry);
    py.globals.set("__project__", PROJECT);
    await py.runPythonAsync(\`
import os, sys, runpy
os.chdir(__project__)
if __project__ not in sys.path:
    sys.path.insert(0, __project__)
for _name, _mod in list(sys.modules.items()):
    if (getattr(_mod, "__file__", None) or "").startswith(__project__):
        del sys.modules[_name]
try:
    runpy.run_path(__entry__, run_name="__main__")
except SystemExit as _e:
    if _e.code not in (None, 0):
        raise
\`);
    postMessage({ type: "done", ok: true });
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    // Show only the user's frames, with project-relative paths (like a
    // normal "python main.py" traceback).
    const lines = msg.split("\\n");
    const first = lines.findIndex((l) => l.includes('File "' + PROJECT + "/"));
    const cleaned = (first === -1
      ? msg
      : "Traceback (most recent call last):\\n" + lines.slice(first).join("\\n")
    ).split(PROJECT + "/").join("");
    line("stderr", cleaned.trim());
    postMessage({ type: "done", ok: false });
  }
};
`;

let worker: Worker | null = null;
let workerUrl: string | null = null;

function getWorker(): Worker {
  if (!worker) {
    workerUrl = URL.createObjectURL(
      new Blob([WORKER_SOURCE(window.location.origin)], { type: "text/javascript" }),
    );
    worker = new Worker(workerUrl, { type: "module" });
  }
  return worker;
}

export function stopPython() {
  worker?.terminate();
  worker = null;
  if (workerUrl) URL.revokeObjectURL(workerUrl);
  workerUrl = null;
}

export function runPython(
  files: ProjectFile[],
  entry: string,
  stdin: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  const w = getWorker();
  let started = performance.now();

  return new Promise<RunResult>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (status: RunResult["status"]) => {
      if (timer) clearTimeout(timer);
      w.onmessage = null;
      w.onerror = null;
      resolve({ status, timeMs: Math.round(performance.now() - started) });
    };
    const armTimer = () => {
      timer = setTimeout(() => {
        handlers.onLine({
          stream: "system",
          text: `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded.`,
        });
        stopPython();
        finish("stopped");
      }, TIME_LIMIT_MS);
    };
    armTimer();
    w.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg?.type === "line") handlers.onLine({ stream: msg.stream, text: msg.text });
      else if (msg?.type === "ready") {
        // Don't count the one-off runtime download against the program.
        started = performance.now();
        if (timer) clearTimeout(timer);
        armTimer();
      } else if (msg?.type === "done") finish(msg.ok ? "success" : "error");
    };
    w.onerror = (e) => {
      handlers.onLine({
        stream: "stderr",
        text: e.message || "Python runtime failed to load.",
      });
      stopPython();
      finish("error");
    };
    w.postMessage({ files, entry, stdin });
  });
}
