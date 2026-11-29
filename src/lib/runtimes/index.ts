/** Single entry point for "Run" on non-preview languages. Loaded lazily. */
import type { LanguageDef, ProjectFile } from "@/lib/languages";
import { runPython, stopPython } from "./python";
import { runRemote, stopRemote } from "./remote";
import { runScript, stopScript } from "./script";
import { runSql } from "./sql";
import type { RunHandlers, RunResult } from "./types";

export function runProgram(
  lang: LanguageDef,
  files: ProjectFile[],
  stdin: string,
  handlers: RunHandlers,
): Promise<RunResult> {
  const entry = files.some((f) => f.path === lang.entry)
    ? lang.entry
    : (files[0]?.path ?? "");
  switch (lang.runtime) {
    case "script":
      return runScript(files, entry, handlers);
    case "python":
      return runPython(files, entry, stdin, handlers);
    case "sql":
      return runSql(files, entry, handlers);
    default:
      return runRemote(lang, files, entry, stdin, handlers);
  }
}

export function stopProgram() {
  stopScript();
  stopPython();
  stopRemote();
}
