/** "stdin" is the text the user typed, echoed like a terminal does. */
export type OutputStream = "stdout" | "stderr" | "info" | "system" | "stdin" | "warn";

export interface OutputLine {
  stream: OutputStream;
  text: string;
}

export interface SqlResultSet {
  columns: string[];
  values: (string | number | null | Uint8Array)[][];
}

export interface RunResult {
  /** Exit status shown in the Output header. */
  status: "success" | "error" | "stopped";
  timeMs: number;
}

export interface RunHandlers {
  onLine: (line: OutputLine) => void;
  onTable?: (table: SqlResultSet) => void;
  /** Raw output that isn't split into lines (e.g. an input() prompt). */
  onChunk?: (stream: OutputStream, text: string) => void;
  /** A passing status shown while running instead of as output (e.g.
   * "Loading Python runtime…"); null clears it. */
  onStatus?: (text: string | null) => void;
  /** The program is waiting for a line; call submit with it (null = EOF). */
  onInputRequest?: (submit: (value: string | null) => void) => void;
}
