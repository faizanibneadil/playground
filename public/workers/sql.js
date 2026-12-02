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
  // Statements run one by one, so earlier results survive a later error and
  // each statement reports what it did.
  const items = [];
  const it = db.iterateStatements(code);
  let offset = 0;
  try {
    for (;;) {
      offset = code.length - (it.getRemainingSQL() ?? "").length;
      const next = it.next();
      if (next.done) break;
      const stmt = next.value;
      const columns = stmt.getColumnNames();
      const values = [];
      while (stmt.step()) values.push(stmt.get());
      const sql = stmt.getSQL();
      stmt.free();
      if (columns.length > 0) items.push({ kind: "table", columns, values });
      else if (/^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*(insert|update|delete|replace)\b/i.test(sql)) {
        const n = db.getRowsModified();
        items.push({ kind: "info", text: `${n} row${n === 1 ? "" : "s"} affected.` });
      }
    }
    postMessage({ type: "done", items, timeMs: Math.round(performance.now() - started) });
  } catch (err) {
    // Where the failing statement starts (after blank lines and comments).
    const rest = code.slice(offset);
    const lead = /^(?:\s|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*/.exec(rest)[0].length;
    const at = offset + lead;
    const statement = code.slice(at).split(";")[0].trim();
    postMessage({
      type: "error",
      items,
      message: String(err?.message ?? err),
      line: code.slice(0, at).split("\n").length,
      statement: statement.length > 160 ? `${statement.slice(0, 160)}…` : statement,
      timeMs: Math.round(performance.now() - started),
    });
  } finally {
    db.close();
  }
};
