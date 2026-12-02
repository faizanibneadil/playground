/**
 * SQL via SQLite compiled to WebAssembly (sql.js), self-hosted under
 * /runtimes/sqljs. Queries run in a Web Worker (public/workers/sql.js), not
 * on the main thread: a query that never ends (e.g. `WITH RECURSIVE` without
 * a LIMIT) can be stopped with Stop, and is stopped automatically after the
 * time limit, without freezing the page. Every run starts from a fresh
 * in-memory database; each SELECT's result is rendered as a table.
 */
import type { ProjectFile } from "@/lib/languages";
import { TIME_LIMITS_MS } from "./limits";
import type { RunHandlers, RunResult } from "./types";

const TIME_LIMIT_MS = TIME_LIMITS_MS.sql;

type ResultItem =
  | {
      kind: "table";
      columns: string[];
      values: (string | number | null | Uint8Array)[][];
    }
  | { kind: "info"; text: string };

type WorkerMessage =
  | { type: "ready" }
  | { type: "done"; items: ResultItem[]; timeMs: number }
  | {
      type: "error";
      items: ResultItem[];
      message: string;
      line: number;
      statement: string;
      timeMs: number;
    }
  | { type: "load-error"; message: string };

let worker: Worker | null = null;
/** Settles the run in progress (used by Stop). */
let finishCurrent: ((result: RunResult) => void) | null = null;

function getWorker(): Worker {
  worker ??= new Worker("/workers/sql.js");
  return worker;
}

/** Kills the worker (and the query in it); the next run starts a new one. */
export function stopSql() {
  worker?.terminate();
  worker = null;
  finishCurrent?.({ status: "stopped", timeMs: 0 });
}

export function runSql(
  files: ProjectFile[],
  entry: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  const code = files.find((f) => f.path === entry)?.content ?? "";
  const w = getWorker();
  let started = performance.now();

  return new Promise<RunResult>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      w.onmessage = null;
      w.onerror = null;
      finishCurrent = null;
      resolve(result);
    };
    finishCurrent = finish;

    const armTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        handlers.onLine({
          stream: "system",
          text: `Stopped: time limit of ${TIME_LIMIT_MS / 1000}s exceeded. Does a recursive query need a LIMIT?`,
        });
        worker?.terminate();
        worker = null;
        finish({ status: "stopped", timeMs: TIME_LIMIT_MS });
      }, TIME_LIMIT_MS);
    };
    armTimer();

    const show = (items: ResultItem[]) => {
      for (const item of items) {
        if (item.kind === "table") handlers.onTable?.(item);
        else handlers.onLine({ stream: "info", text: item.text });
      }
    };
    w.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const msg = e.data;
      if (msg.type === "ready") {
        // Don't count the one-off SQLite download against the query.
        started = performance.now();
        armTimer();
      } else if (msg.type === "load-error") {
        handlers.onLine({
          stream: "stderr",
          text: `Could not load SQLite: ${msg.message}`,
        });
        finish({ status: "error", timeMs: 0 });
      } else if (msg.type === "error") {
        show(msg.items);
        handlers.onLine({
          stream: "stderr",
          text: `Error on line ${msg.line}: ${msg.message}${msg.statement ? `\n  in: ${msg.statement}` : ""}`,
        });
        finish({ status: "error", timeMs: msg.timeMs });
      } else if (msg.type === "done") {
        show(msg.items);
        if (msg.items.length === 0)
          handlers.onLine({ stream: "info", text: "Query OK." });
        finish({ status: "success", timeMs: msg.timeMs });
      }
    };
    w.onerror = (e) => {
      handlers.onLine({ stream: "stderr", text: e.message || "SQLite worker failed." });
      worker?.terminate();
      worker = null;
      finish({ status: "error", timeMs: Math.round(performance.now() - started) });
    };
    w.postMessage({ code });
  });
}
