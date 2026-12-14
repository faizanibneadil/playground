"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Playground } from "@/components/playground/Playground";
import { PlaygroundProvider } from "@/context/playground-context";
import { templateLanguageSlug } from "@/lib/languages";
import { selfHostMonaco } from "@/lib/monaco/self-hosted";
import {
  loadTemplate,
  peekTemplateFiles,
  type TemplateFiles,
} from "@/lib/template-files";
import { getTemplate } from "@/lib/templates";
import { TemplateRunProvider } from "./template-run";

// The template pages are cross-origin isolated: Monaco must come from this
// site, not the CDN (see lib/monaco/self-hosted).
selfHostMonaco();

/**
 * A Vite template in the same playground as the languages (files, editor,
 * agent, theory), with a Preview panel that runs the template's dev server.
 * Loads the template's files first: they are its playground's starter.
 */
export function TemplateWorkspace({ slug }: { slug: string }) {
  const template = getTemplate(slug);
  const [files, setFiles] = useState<TemplateFiles | null>(() => peekTemplateFiles(slug));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    loadTemplate(slug, abort.signal)
      .then(setFiles)
      .catch((err: unknown) => {
        if (!abort.signal.aborted) setError(String((err as Error)?.message ?? err));
      });
    return () => abort.abort();
  }, [slug]);

  if (!template) return null;
  if (!files) {
    return (
      <div className="flex h-full items-center justify-center gap-2 bg-background p-4 text-center text-xs text-muted-foreground">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : (
          <>
            <Loader2 className="size-4 animate-spin" /> Loading the {template.name}{" "}
            template…
          </>
        )}
      </div>
    );
  }

  return (
    <PlaygroundProvider key={slug} language={templateLanguageSlug(slug)}>
      <TemplateRunProvider template={template} files={files}>
        <Playground />
      </TemplateRunProvider>
    </PlaygroundProvider>
  );
}
