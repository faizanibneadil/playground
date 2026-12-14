"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Loader2,
  RotateCcw,
  RotateCw,
  SquareTerminal,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { PanelClose } from "@/components/playground/PanelClose";
import { PanelMaximize } from "@/components/playground/PanelMaximize";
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
 * The Preview / Output panel of a template playground: the template's Vite
 * dev server (running in the Wasmer sandbox of TemplateRunProvider) and its
 * terminal. Browsers that can't run the sandbox get the explanation here,
 * while the files, editor, agent and theory keep working.
 */
export function TemplateOutputPanel() {
  const { template, problem, isolated, sandbox } = useTemplateRun();
  const phase = sandbox.status.phase;
  const [tab, setTab] = useState<"preview" | "terminal">(
    phase === "ready" ? "preview" : "terminal",
  );

  // Show the app as soon as it's up; the terminal while it isn't.
  useEffect(() => {
    if (phase === "ready") setTab("preview");
    else if (phase === "error" || phase === "downloading") setTab("terminal");
  }, [phase]);

  return (
    <section
      className="flex h-full min-w-0 flex-col bg-panel"
      aria-label="Preview and terminal"
    >
      <div
        className="flex h-11 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-1.5"
        role="tablist"
      >
        <TabButton
          active={tab === "preview"}
          onClick={() => setTab("preview")}
          icon={<Globe className="size-3.5" />}
        >
          Preview
        </TabButton>
        <TabButton
          active={tab === "terminal"}
          onClick={() => setTab("terminal")}
          icon={<SquareTerminal className="size-3.5" />}
        >
          Terminal
        </TabButton>
        <span className="flex min-w-0 flex-1 justify-end px-1">
          {problem ? null : <StatusPill status={sandbox.status} />}
        </span>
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
      </div>

      <div className="relative min-h-0 flex-1">
        {problem ? (
          <div className="absolute inset-0 overflow-y-auto">
            <TemplateUnsupported template={template} problem={problem} />
          </div>
        ) : (
          <>
            {/* The iframe stays attached while the terminal is shown. */}
            <div
              ref={sandbox.attachPreview}
              className={cn(
                "absolute inset-0 bg-white",
                tab !== "preview" && "invisible",
              )}
            />
            {tab === "preview" && phase !== "ready" && (
              <div className="absolute inset-0 bg-panel">
                <Centered>
                  {phase === "error" ? (
                    "The dev server isn't running. See the terminal, or Restart."
                  ) : (
                    <>
                      <Loader2 className="size-4 animate-spin" /> {PHASE_LABEL[phase]}…
                    </>
                  )}
                </Centered>
              </div>
            )}
            {tab === "terminal" && <Terminal logs={sandbox.logs} />}
          </>
        )}
      </div>
    </section>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      {children}
    </button>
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
