"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { CodeEditor } from "@/components/playground/CodeEditor";
import { ThemeToggle } from "@/components/playground/ThemeToggle";
import { BrandBox, TopNav } from "@/components/playground/TopNav";
import type { ProjectFile } from "@/lib/languages";
import { selfHostMonaco } from "@/lib/monaco/self-hosted";
import { loadTemplateFiles, type TemplateFiles } from "@/lib/template-files";
import { getTemplate } from "@/lib/templates";
import { cn } from "@/lib/utils";
import { TemplateFileTree } from "./TemplateFileTree";

const PANEL =
  "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-panel";
selfHostMonaco();

const NO_PATHS: ReadonlySet<string> = new Set();
const PANEL_HEADER =
  "flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-xs font-medium text-muted-foreground";

/**
 * Wasmer runs its workers on SharedArrayBuffer, which needs a cross-origin
 * isolated page (COOP/COEP headers, see public/_headers). A client-side
 * navigation into this page keeps the previous document's (non-isolated)
 * state, so reload once to get the headers applied.
 */
function useCrossOriginIsolation() {
  const [isolated, setIsolated] = useState<boolean | null>(null);
  useEffect(() => {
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
  }, []);
  return isolated;
}

export function TemplatePlayground({ slug }: { slug: string }) {
  const template = getTemplate(slug);
  const isolated = useCrossOriginIsolation();
  const [loaded, setLoaded] = useState<TemplateFiles | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [activePath, setActivePath] = useState(template?.openFirst ?? "");

  useEffect(() => {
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
  }, [slug]);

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
      </div>

      <main className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2 px-2 pb-2 lg:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1">
        <section aria-label="Files" className={cn(PANEL, "hidden lg:flex")}>
          <div className={PANEL_HEADER}>Files</div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {files.length > 0 && (
              <TemplateFileTree
                files={files}
                activePath={activePath}
                dirty={NO_PATHS}
                onOpen={setActivePath}
              />
            )}
          </div>
        </section>

        <section aria-label="Editor" className={PANEL}>
          <div className={PANEL_HEADER}>
            <span className="truncate font-mono">{activePath}</span>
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

        <section aria-label="Preview" className={PANEL}>
          <div className={PANEL_HEADER}>Preview</div>
          <div className="min-h-0 flex-1">
            <Centered>
              {isolated === null
                ? "Checking the browser…"
                : isolated
                  ? "Cross-origin isolated — ready for Wasmer."
                  : "This page isn't cross-origin isolated, so Wasmer can't start."}
            </Centered>
          </div>
        </section>
      </main>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center gap-2 p-4 text-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}
