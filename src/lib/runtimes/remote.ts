/**
 * Compiled / server-side languages (Java, C, C++, Go, Rust, …) can't run in
 * the browser, so they go to a code-execution service configured with
 * NEXT_PUBLIC_RUNNER_URL (e.g. a self-hosted Judge0 / Piston behind a small
 * adapter, or any paid execution API).
 *
 * Contract — POST <NEXT_PUBLIC_RUNNER_URL>
 *   request:  { language: "java", files: [{ path, content }], entry: "Main.java", stdin: "" }
 *   response: { stdout: string, stderr: string, exitCode: number, timeMs?: number }
 */
import type { ProjectFile } from "@/lib/languages";
import type { RunHandlers, RunResult } from "./types";

export const RUNNER_URL = process.env.NEXT_PUBLIC_RUNNER_URL ?? "";

let controller: AbortController | null = null;

export function stopRemote() {
  controller?.abort();
  controller = null;
}

export async function runRemote(
  language: { name: string; runnerId?: string },
  files: ProjectFile[],
  entry: string,
  stdin: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  if (!RUNNER_URL) {
    handlers.onLine({
      stream: "system",
      text: `${language.name} is compiled on a server, and no code-execution server is connected to this playground yet.`,
    });
    handlers.onLine({
      stream: "system",
      text: "Set NEXT_PUBLIC_RUNNER_URL to enable it (see src/lib/runtimes/remote.ts).",
    });
    return { status: "error", timeMs: 0 };
  }

  stopRemote();
  controller = new AbortController();
  const started = performance.now();
  try {
    const res = await fetch(RUNNER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: language.runnerId, files, entry, stdin }),
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => null)) as {
      stdout?: string;
      stderr?: string;
      exitCode?: number;
      timeMs?: number;
      message?: string;
    } | null;
    if (!res.ok || !body) {
      handlers.onLine({
        stream: "stderr",
        text: body?.message ?? `Runner request failed (${res.status}).`,
      });
      return { status: "error", timeMs: Math.round(performance.now() - started) };
    }
    if (body.stdout)
      handlers.onLine({ stream: "stdout", text: body.stdout.replace(/\n$/, "") });
    if (body.stderr)
      handlers.onLine({ stream: "stderr", text: body.stderr.replace(/\n$/, "") });
    return {
      status: (body.exitCode ?? 0) === 0 ? "success" : "error",
      timeMs: body.timeMs ?? Math.round(performance.now() - started),
    };
  } catch (err) {
    if ((err as Error).name === "AbortError") return { status: "stopped", timeMs: 0 };
    handlers.onLine({
      stream: "stderr",
      text: `Could not reach the runner: ${String(err)}`,
    });
    return { status: "error", timeMs: Math.round(performance.now() - started) };
  } finally {
    controller = null;
  }
}
