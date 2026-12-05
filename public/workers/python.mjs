/*
 * Python (Pyodide) worker. A real same-origin file — not a blob: URL — so the
 * stdin service worker (/stdin-sw.js) controls it and input() can block on a
 * synchronous request until the user types a line in the Output panel.
 * Driven by src/lib/runtimes/python.ts.
 */
import { loadPyodide } from "/runtimes/pyodide/pyodide.mjs";

let pyodidePromise = null;
const PROJECT = "/home/pyodide/project";

function rmrf(fs, path) {
  if (!fs.analyzePath(path).exists) return;
  for (const name of fs.readdir(path)) {
    if (name === "." || name === "..") continue;
    const p = `${path}/${name}`;
    if (fs.isDir(fs.stat(p).mode)) rmrf(fs, p);
    else fs.unlink(p);
  }
  fs.rmdir(path);
}

/** Streams raw text (prompts without a newline included) to the page. */
function writer(stream) {
  const decoder = new TextDecoder();
  return {
    write: (buffer) => {
      const text = decoder.decode(buffer, { stream: true });
      if (text) postMessage({ type: "chunk", stream, text });
      return buffer.length;
    },
    isatty: true, // line-buffered like a terminal, so output shows up as it's printed
  };
}

/** Blocks until the page sends the next input line; null means EOF. */
function readLine(runId, seq, interactive) {
  const key = `${runId}:${seq}`;
  postMessage({ type: "input", key, interactive });
  if (!interactive) return null;
  for (;;) {
    const xhr = new XMLHttpRequest();
    try {
      xhr.open("GET", `/__stdin__/?key=${encodeURIComponent(key)}`, false);
      xhr.send();
    } catch {
      return null;
    }
    if (xhr.status === 202) continue; // held too long — ask again
    if (xhr.status !== 200) return null;
    return `${xhr.responseText}\n`;
  }
}

self.onmessage = async (e) => {
  const { files, entry, runId, interactive, indexURL, packageBaseUrl } = e.data;
  const line = (stream, text) => postMessage({ type: "line", stream, text });
  try {
    const firstLoad = pyodidePromise === null;
    if (firstLoad) line("system", "Loading Python runtime…");
    pyodidePromise ??= loadPyodide({ indexURL, packageBaseUrl });
    const py = await pyodidePromise;
    if (firstLoad) postMessage({ type: "ready" });

    const fs = py.FS;
    // The last run chdir'd into the project; a busy cwd can't be removed.
    fs.chdir("/");
    rmrf(fs, PROJECT);
    fs.mkdirTree(PROJECT);
    for (const f of files) {
      fs.mkdirTree(`${PROJECT}/${f.path}`.replace(/\/[^/]*$/, ""));
      fs.writeFile(`${PROJECT}/${f.path}`, f.content);
    }

    let seq = 0;
    py.setStdin({
      stdin: () => readLine(runId, seq++, interactive) ?? undefined,
      autoEOF: true,
    });
    py.setStdout(writer("stdout"));
    py.setStderr(writer("stderr"));

    const code = files.find((f) => f.path === entry)?.content ?? "";
    try {
      await py.loadPackagesFromImports(code, {
        messageCallback: (m) => line("system", m),
        errorCallback: (m) => line("stderr", m),
      });
    } catch (err) {
      line(
        "stderr",
        `Could not download a package: ${err?.message ?? JSON.stringify(err)}`,
      );
    }

    py.globals.set("__entry__", `${PROJECT}/${entry}`);
    py.globals.set("__project__", PROJECT);
    await py.runPythonAsync(`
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
finally:
    sys.stdout.flush()
    sys.stderr.flush()
`);
    postMessage({ type: "done", ok: true });
  } catch (err) {
    const msg = String(err?.message ?? err);
    // Show only the user's frames, with project-relative paths (like a
    // normal "python main.py" traceback).
    const lines = msg.split("\n");
    const first = lines.findIndex((l) => l.includes(`File "${PROJECT}/`));
    const cleaned = (
      first === -1
        ? msg
        : `Traceback (most recent call last):\n${lines.slice(first).join("\n")}`
    )
      .split(`${PROJECT}/`)
      .join("");
    line("stderr", cleaned.trim());
    postMessage({ type: "done", ok: false });
  }
};
