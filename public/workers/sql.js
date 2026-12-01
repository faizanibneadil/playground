/*
 * SQLite (sql.js, WebAssembly) worker. Queries run here, never on the page's
 * main thread, so a runaway query — e.g. a recursive CTE without a LIMIT —
 * can't freeze the tab: the page terminates this worker on Stop or when the
 * time limit passes. Driven by src/lib/runtimes/sql.ts.
 */
importScripts("/runtimes/sqljs/sql-wasm.js");

let sqlPromise = null;

self.onmessage = async (e) => {
  const { code } = e.data;
  sqlPromise ??= self.initSqlJs({ locateFile: () => "/runtimes/sqljs/sql-wasm.wasm" });
  let SQL;
  try {
    SQL = await sqlPromise;
  } catch (err) {
    sqlPromise = null;
    postMessage({ type: "load-error", message: String(err?.message ?? err) });
    return;
  }
  // The runtime is loaded: only the query itself counts against the limit.
  postMessage({ type: "ready" });

  const started = performance.now();
  // Every run starts from a fresh in-memory database.
  const db = new SQL.Database();
  try {
    const results = db.exec(code);
    postMessage({
      type: "done",
      results: results.map((r) => ({ columns: r.columns, values: r.values })),
      changes: db.getRowsModified(),
      timeMs: Math.round(performance.now() - started),
    });
  } catch (err) {
    postMessage({
      type: "error",
      message: String(err?.message ?? err),
      timeMs: Math.round(performance.now() - started),
    });
  } finally {
    db.close();
  }
};
