/*
 * JavaScript / TypeScript runner worker. A real same-origin file — not a
 * blob: URL — so the stdin service worker (/stdin-sw.js) controls it and
 * prompt() can block on a synchronous request until the user types a line
 * in the Output panel. It only loads the runner the page sends (a data: URL
 * built in src/lib/runtimes/script.ts), which then imports the program.
 */
self.onmessage = (e) => {
  self.onmessage = null;
  import(e.data.boot).catch((err) => {
    postMessage({ type: "lines", lines: [{ stream: "stderr", text: String(err) }] });
    postMessage({ type: "done", ok: false, timeMs: 0 });
  });
};
