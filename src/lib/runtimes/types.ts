export type OutputStream = "stdout" | "stderr" | "info" | "system";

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
}
