"use client";

import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Globe,
  Loader2,
  RotateCcw,
  RotateCw,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ConsoleView,
  SectionHeader,
  SplitHandle,
} from "@/components/playground/OutputPanel";
import { PanelClose } from "@/components/playground/PanelClose";
import { PanelMaximize } from "@/components/playground/PanelMaximize";
import { usePlayground } from "@/context/playground-context";
import { cn } from "@/lib/utils";
import { TemplateUnsupported } from "./TemplateUnsupported";
import { useTemplateRun } from "./template-run";
import type { LogLine, SandboxStatus } from "./use-template-sandbox";

const ICON_BUTTON =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

const PHASE_LABEL: Record<SandboxStatus["phase"], string> = {
  idle: "Waiting",
  downloading: "Downloading runtime",
  installing: "Installing dependencies",
  starting: "Starting Vite",
  ready: "Running",
  error: "Stopped",
};

/** Static pill for browsers that can't run the sandbox: nothing is waiting. */
function UnsupportedPill() {
  return (
    <span
      role="status"
      title="This browser can't run the template sandbox"
      className="inline-flex h-6 min-w-0 items-center gap-1.5 truncate rounded-4xl border border-warning/30 bg-warning/10 px-2 text-[11px] font-medium text-warning"
    >
      <Ban className="size-3 shrink-0" />
      <span className="truncate">Not supported</span>
    </span>
  );
}

function StatusPill({ status }: { status: SandboxStatus }) {
  const busy = status.phase !== "ready" && status.phase !== "error";
  return (
    <span
      role="status"
      title={PHASE_LABEL[status.phase]}
      className={cn(
        "inline-flex h-6 min-w-0 items-center gap-1.5 truncate rounded-4xl border px-2 text-[11px] font-medium",
        status.phase === "ready" && "border-success/30 bg-success/10 text-success",
        status.phase === "error" &&
          "border-destructive/30 bg-destructive/10 text-destructive",
        busy && "border-border bg-background text-muted-foreground",
      )}
    >
      {busy && <Loader2 className="size-3 shrink-0 animate-spin" />}
      {status.phase === "ready" && <CheckCircle2 className="size-3 shrink-0" />}
      {status.phase === "error" && <AlertTriangle className="size-3 shrink-0" />}
      <span className="truncate">
        {PHASE_LABEL[status.phase]}
        {status.phase === "downloading" && status.detail ? ` ${status.detail}` : ""}
      </span>
    </span>
  );
}

/**
 * The Preview panel of a template playground: the template's Vite dev
 * server (running in the Wasmer sandbox of TemplateRunProvider) over the
 * same Console section as a language preview. The sandbox's terminal is
 * under the editor (TemplateTerminalSplit). Browsers that can't run the
 * sandbox get the explanation here, while the files, editor, agent and
 * theory keep working.
 */
export function TemplateOutputPanel() {
  const { state, actions } = usePlayground();
  const { template, problem, isolated, sandbox } = useTemplateRun();
  const phase = sandbox.status.phase;

  // Same accordion as a language preview: either section can be closed,
  // never both.
  const [previewOpen, setPreviewOpen] = useState(true);
  const [consoleOpen, setConsoleOpen] = useState(false);
  function togglePreview() {
    if (previewOpen && !consoleOpen) setConsoleOpen(true);
    setPreviewOpen(!previewOpen);
  }
  function toggleConsole() {
    if (consoleOpen && !previewOpen) setPreviewOpen(true);
    setConsoleOpen(!consoleOpen);
  }
  const [previewRatio, setPreviewRatio] = useState(0.6);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const errorCount = state.logs.filter((l) => l.level === "error").length;

  return (
    <section className="flex h-full min-w-0 flex-col bg-panel" aria-label="Preview">
      <div ref={splitRef} className="flex min-h-0 flex-1 flex-col">
        <SectionHeader
          icon={Globe}
          iconClass="bg-primary/12 text-primary"
          title="Preview"
          open={previewOpen}
          onToggle={togglePreview}
          controls="template-preview-body"
          className="border-b"
          badge={problem ? null : <StatusPill status={sandbox.status} />}
        >
          <button
            type="button"
            title="Restart the sandbox (reinstalls and restarts Vite; keeps your edits)"
            aria-label="Restart sandbox"
            onClick={sandbox.restart}
            disabled={!isolated || problem !== null}
            className={ICON_BUTTON}
          >
            <RotateCcw className="size-3.5" />
          </button>
          <button
            type="button"
            title="Reload the preview"
            aria-label="Reload the preview"
            onClick={sandbox.reloadPreview}
            disabled={phase !== "ready"}
            className={ICON_BUTTON}
          >
            <RotateCw className="size-3.5" />
          </button>
          <PanelMaximize id="output" />
          <PanelClose id="output" />
        </SectionHeader>

        {/* Stays mounted while collapsed, so the page keeps running and logging. */}
        <div
          id="template-preview-body"
          className={cn("relative min-h-0 bg-white", !previewOpen && "hidden")}
          style={{ flex: consoleOpen ? `${previewRatio} 1 0` : "1 1 0" }}
        >
          {problem ? (
            <div className="absolute inset-0 overflow-y-auto bg-panel">
              <TemplateUnsupported template={template} problem={problem} />
            </div>
          ) : (
            <>
              <div ref={sandbox.attachPreview} className="absolute inset-0 bg-white" />
              {phase !== "ready" && (
                <div className="absolute inset-0 bg-panel">
                  <Centered>
                    {phase === "error" ? (
                      "The dev server isn't running. See the Terminal under the editor, or Restart."
                    ) : (
                      <>
                        <Loader2 className="size-4 animate-spin" /> {PHASE_LABEL[phase]}…
                      </>
                    )}
                  </Centered>
                </div>
              )}
            </>
          )}
        </div>
        {previewOpen && consoleOpen && (
          <SplitHandle
            containerRef={splitRef}
            ratio={previewRatio}
            onChange={setPreviewRatio}
          />
        )}

        <SectionHeader
          icon={SquareTerminal}
          iconClass="bg-css-accent/12 text-css-accent"
          title="Console"
          open={consoleOpen}
          onToggle={toggleConsole}
          controls="template-console-body"
          className={cn(
            previewOpen && !consoleOpen && "border-t",
            consoleOpen && "border-b",
          )}
          badge={
            state.logs.length > 0 && (
              <span
                className={cn(
                  "rounded-4xl px-1.5 font-mono text-[10px] tabular-nums",
                  errorCount > 0
                    ? "bg-destructive/15 text-destructive"
                    : "bg-accent text-muted-foreground",
                )}
              >
                {state.logs.length}
              </span>
            )
          }
        >
          <button
            type="button"
            className={ICON_BUTTON}
            onClick={() => actions.clearLogs()}
            disabled={state.logs.length === 0}
            title="Clear console"
            aria-label="Clear console"
          >
            <Trash2 className="size-3.5" />
          </button>
        </SectionHeader>
        {consoleOpen && (
          <div
            id="template-console-body"
            className="relative min-h-0 bg-editor"
            style={{ flex: previewOpen ? `${1 - previewRatio} 1 0` : "1 1 0" }}
          >
            <div className="absolute inset-0">
              <ConsoleView logs={state.logs} dropped={state.logsDropped} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The editor of a template playground with the sandbox's terminal under
 * it: the same accordion and drag bar as the preview and its console.
 */
export function TemplateTerminalSplit({ children }: { children: ReactNode }) {
  const { sandbox, problem } = useTemplateRun();
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [editorRatio, setEditorRatio] = useState(0.65);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const errors = sandbox.status.phase === "error" || problem !== null;

  return (
    <div ref={splitRef} className="flex min-h-0 flex-1 flex-col">
      <div
        className="relative min-h-0"
        style={{ flex: terminalOpen ? `${editorRatio} 1 0` : "1 1 0" }}
      >
        {children}
      </div>
      {terminalOpen && (
        <SplitHandle
          containerRef={splitRef}
          ratio={editorRatio}
          onChange={setEditorRatio}
          label="Resize editor and terminal"
        />
      )}
      <SectionHeader
        icon={SquareTerminal}
        iconClass={
          errors ? "bg-destructive/12 text-destructive" : "bg-success/12 text-success"
        }
        title="Terminal"
        open={terminalOpen}
        onToggle={() => setTerminalOpen(!terminalOpen)}
        controls="template-terminal-body"
        className={terminalOpen ? "border-b" : "border-t"}
        badge={problem ? <UnsupportedPill /> : <StatusPill status={sandbox.status} />}
      />
      {terminalOpen && (
        <div
          id="template-terminal-body"
          className="relative min-h-0"
          style={{ flex: `${1 - editorRatio} 1 0` }}
        >
          {problem ? (
            <div className="absolute inset-0 overflow-auto bg-editor px-3 py-2 font-mono text-[12px] leading-relaxed text-muted-foreground">
              This browser can&apos;t run the template sandbox. See the Preview panel for
              what to do.
            </div>
          ) : (
            <Terminal logs={sandbox.logs} />
          )}
        </div>
      )}
    </div>
  );
}

function Terminal({ logs }: { logs: LogLine[] }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const count = logs.length;
  // Follow the output (scrolls only this box, never the workspace).
  useEffect(() => {
    const box = boxRef.current;
    if (box && count > 0) box.scrollTop = box.scrollHeight;
  }, [count]);
  return (
    <div
      ref={boxRef}
      className="absolute inset-0 overflow-auto bg-editor px-3 py-2 font-mono text-[12px] leading-relaxed"
    >
      {logs.map((line) => (
        <div
          key={line.id}
          className={cn(
            "break-words whitespace-pre-wrap",
            line.stream === "stderr" && "text-warning",
            line.stream === "system" && "text-primary",
          )}
        >
          {line.text || " "}
        </div>
      ))}
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center gap-2 p-4 text-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}
