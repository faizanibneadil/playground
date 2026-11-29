/** SQL via SQLite compiled to WebAssembly (sql.js), self-hosted under
 * /runtimes/sqljs. Every run starts from a fresh in-memory database, like an
 * online SQL compiler; each SELECT's result is rendered as a table. */
import initSqlJs from "sql.js";
import type { ProjectFile } from "@/lib/languages";
import type { RunHandlers, RunResult } from "./types";

let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

export async function runSql(
  files: ProjectFile[],
  entry: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  sqlPromise ??= initSqlJs({ locateFile: () => "/runtimes/sqljs/sql-wasm.wasm" });
  let SQL: Awaited<typeof sqlPromise>;
  try {
    SQL = await sqlPromise;
  } catch (err) {
    sqlPromise = null;
    handlers.onLine({ stream: "stderr", text: `Could not load SQLite: ${String(err)}` });
    return { status: "error", timeMs: 0 };
  }

  const started = performance.now();
  const db = new SQL.Database();
  try {
    const code = files.find((f) => f.path === entry)?.content ?? "";
    const results = db.exec(code);
    for (const r of results) handlers.onTable?.({ columns: r.columns, values: r.values });
    const changes = db.getRowsModified();
    if (results.length === 0) {
      handlers.onLine({
        stream: "info",
        text: changes > 0 ? `Query OK, ${changes} row(s) affected.` : "Query OK.",
      });
    }
    return { status: "success", timeMs: Math.round(performance.now() - started) };
  } catch (err) {
    handlers.onLine({ stream: "stderr", text: `Error: ${(err as Error).message}` });
    return { status: "error", timeMs: Math.round(performance.now() - started) };
  } finally {
    db.close();
  }
}
