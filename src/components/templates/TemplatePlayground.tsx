"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Loader2,
  RotateCcw,
  RotateCw,
  SquareTerminal,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { CodeEditor } from "@/components/playground/CodeEditor";
import { ThemeToggle } from "@/components/playground/ThemeToggle";
import { BrandBox, TopNav } from "@/components/playground/TopNav";
import type { ProjectFile } from "@/lib/languages";
import { selfHostMonaco } from "@/lib/monaco/self-hosted";
import { loadTemplateFiles, type TemplateFiles } from "@/lib/template-files";
import { getTemplate } from "@/lib/templates";
import { cn } from "@/lib/utils";
import {
  checkTemplateSupport,
  type TemplateSupport,
  type TemplateSupportProblem,
} from "@/lib/wasmer/support";
import { TemplateFileTree } from "./TemplateFileTree";
import { TemplateUnsupported } from "./TemplateUnsupported";
import {
  type LogLine,
  type SandboxStatus,
  useTemplateSandbox,
} from "./use-template-sandbox";

selfHostMonaco();

const PANEL =
  "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-panel";
const PANEL_HEADER =
  "flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-xs font-medium text-muted-foreground";
const ICON_BUTTON =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/**
 * Checks right away, on the client, whether this browser can run the
 * template sandbox at all (see src/lib/wasmer/support.ts). `null` until the
 * check has run.
 */
function useTemplateSupport() {
  const [support, setSupport] = useState<TemplateSupport | null>(null);
  useEffect(() => setSupport(checkTemplateSupport()), []);
  return support;
}

/**
 * Wasmer runs its workers on SharedArrayBuffer, which needs a cross-origin
 * isolated page (COOP/COEP headers, see public/_headers). A client-side
 * navigation into this page keeps the previous document's (non-isolated)
 * state, so reload once to get the headers applied. Skipped (and stays
 * `null`) while `enabled` is false.
 */
function useCrossOriginIsolation(enabled: boolean) {
  const [isolated, setIsolated] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    if (window.crossOriginIsolated) {
      sessionStorage.removeItem("templates:coi-reload");
      setIsolated(true);
      return;
    }
    if (!sessionStorage.getItem("templates:coi-reload")) {
      sessionStorage.setItem("templates:coi-reload", "1");
      window.location.reload();
      return;
    }
    setIsolated(false);
  }, [enabled]);
  return isolated;
}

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
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-4xl border px-2 text-[11px] font-medium",
        status.phase === "ready" && "border-success/30 bg-success/10 text-success",
        status.phase === "error" &&
          "border-destructive/30 bg-destructive/10 text-destructive",
        busy && "border-border bg-background text-muted-foreground",
      )}
    >
      {busy && <Loader2 className="size-3 animate-spin" />}
      {status.phase === "ready" && <CheckCircle2 className="size-3" />}
      {status.phase === "error" && <AlertTriangle className="size-3" />}
      {PHASE_LABEL[status.phase]}
      {status.phase === "downloading" && status.detail ? ` ${status.detail}` : ""}
    </span>
  );
}

export function TemplatePlayground({ slug }: { slug: string }) {
  const template = getTemplate(slug);
  const support = useTemplateSupport();
  const supported = support?.ok === true;
  const isolated = useCrossOriginIsolation(supported);
  // Known before anything is downloaded: say so instead of starting.
  const problem: TemplateSupportProblem | null =
    support && !support.ok ? support.problem : isolated === false ? "isolation" : null;
  const [loaded, setLoaded] = useState<TemplateFiles | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [activePath, setActivePath] = useState(template?.openFirst ?? "");
  const [tab, setTab] = useState<"preview" | "terminal">("terminal");

  useEffect(() => {
    if (!supported) return;
    const abort = new AbortController();
    loadTemplateFiles(slug, abort.signal)
      .then((result) => {
        setLoaded(result);
        setFiles(result.editable);
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted)
          setLoadError(String((error as Error)?.message ?? error));
      });
    return () => abort.abort();
  }, [slug, supported]);

  const sandbox = useTemplateSandbox({
    files: loaded,
    editable: files,
    enabled: isolated === true,
  });

  // Show the app as soon as it's up; the terminal while it isn't.
  const phase = sandbox.status.phase;
  useEffect(() => {
    if (phase === "ready") setTab("preview");
    else if (phase === "error" || phase === "downloading") setTab("terminal");
  }, [phase]);

  if (!template) return null;

  function updateFile(path: string, content: string) {
    setFiles((prev) => prev.map((f) => (f.path === path ? { ...f, content } : f)));
  }

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
        <BrandBox />
        <TopNav />
        <span className="flex-1" />
        <ThemeToggle />
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-2">
        <Link
          href="/templates/"
          className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-3.5" />
          Templates
        </Link>
        <h1 className="flex items-center gap-2 text-sm font-semibold">
          <LanguageIcon
            icon={template.icon}
            monogram={template.name.slice(0, 2)}
            color={template.color}
            className="size-4"
          />
          {template.name}
          <span className="rounded-4xl border border-border bg-panel px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {template.language}
          </span>
        </h1>
        <span className="flex-1" />
        {problem ? null : <StatusPill status={sandbox.status} />}
        <button
          type="button"
          title="Restart the sandbox (reinstalls and restarts Vite; keeps your edits)"
          aria-label="Restart sandbox"
          onClick={sandbox.restart}
          disabled={!isolated || !loaded || problem !== null}
          className={cn(ICON_BUTTON, "w-auto gap-1.5 px-2 text-xs font-medium")}
        >
          <RotateCcw className="size-3.5" />
          Restart
        </button>
      </div>

      {problem ? (
        <TemplateUnsupported template={template} problem={problem} />
      ) : (
        <main className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2 px-2 pb-2 lg:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1">
          <section aria-label="Files" className={cn(PANEL, "hidden lg:flex")}>
            <div className={PANEL_HEADER}>Files</div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <TemplateFileTree
                files={files}
                activePath={activePath}
                dirty={sandbox.dirty}
                onOpen={setActivePath}
              />
            </div>
          </section>

          <section aria-label="Editor" className={PANEL}>
            <div className={PANEL_HEADER}>
              <span className="truncate font-mono">{activePath}</span>
              {sandbox.dirty.has(activePath) && (
                <span className="text-[11px] text-muted-foreground">· saving…</span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-editor">
              {loadError ? (
                <p className="p-4 text-sm text-destructive">{loadError}</p>
              ) : loaded ? (
                <CodeEditor
                  files={files}
                  activePath={activePath}
                  onChange={updateFile}
                  typeCheck={false}
                />
              ) : (
                <Centered>
                  <Loader2 className="size-4 animate-spin" /> Loading template…
                </Centered>
              )}
            </div>
          </section>

          <section aria-label="Preview and terminal" className={PANEL}>
            <div className={cn(PANEL_HEADER, "gap-1 px-1.5")} role="tablist">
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
              <span className="flex-1" />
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
            </div>
            <div className="relative min-h-0 flex-1">
              {/* The iframe stays mounted while the terminal is shown. */}
              <div
                ref={sandbox.previewRef}
                className={cn(
                  "absolute inset-0 bg-white",
                  tab !== "preview" && "invisible",
                )}
              />
              {tab === "preview" && phase !== "ready" && (
                <div className="absolute inset-0 bg-panel">
                  <Centered>
                    {isolated === false ? (
                      "This page isn't cross-origin isolated, so Wasmer can't run here."
                    ) : phase === "error" ? (
                      "The dev server isn't running — see the terminal, or Restart."
                    ) : (
                      <>
                        <Loader2 className="size-4 animate-spin" /> {PHASE_LABEL[phase]}…
                      </>
                    )}
                  </Centered>
                </div>
              )}
              {tab === "terminal" && (
                <Terminal logs={sandbox.logs} notIsolated={isolated === false} />
              )}
            </div>
          </section>
        </main>
      )}
    </div>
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
        "flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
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

function Terminal({ logs, notIsolated }: { logs: LogLine[]; notIsolated: boolean }) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const count = logs.length;
  useEffect(() => {
    if (count > 0) endRef.current?.scrollIntoView({ block: "end" });
  }, [count]);
  return (
    <div className="absolute inset-0 overflow-auto bg-editor px-3 py-2 font-mono text-[12px] leading-relaxed">
      {notIsolated && (
        <p className="text-destructive">
          This page isn't cross-origin isolated (missing COOP/COEP headers), so Wasmer's
          SharedArrayBuffer isn't available.
        </p>
      )}
      {logs.map((line) => (
        <div
          key={line.id}
          className={cn(
            "break-words whitespace-pre-wrap",
            line.stream === "stderr" && "text-warning",
            line.stream === "system" && "text-primary",
          )}
        >
          {line.text || " "}
        </div>
      ))}
      <div ref={endRef} />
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
