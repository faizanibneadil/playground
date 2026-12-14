"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { usePlayground } from "@/context/playground-context";
import type { TemplateFiles } from "@/lib/template-files";
import type { TemplateDef } from "@/lib/templates";
import {
  checkTemplateSupport,
  type TemplateSupport,
  type TemplateSupportProblem,
} from "@/lib/wasmer/support";
import { useTemplateSandbox } from "./use-template-sandbox";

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

interface TemplateRun {
  template: TemplateDef;
  /** Why this browser can't run the template, known before any download. */
  problem: TemplateSupportProblem | null;
  isolated: boolean | null;
  sandbox: ReturnType<typeof useTemplateSandbox>;
}

const TemplateRunContext = createContext<TemplateRun | null>(null);

/** The running template, for the Preview panel of a template playground. */
export function useTemplateRun() {
  const ctx = useContext(TemplateRunContext);
  if (!ctx) throw new Error("useTemplateRun must be used within a TemplateWorkspace");
  return ctx;
}

/**
 * Owns the template's Wasmer sandbox above the workspace panels, so it keeps
 * running while the Preview panel is closed, and feeds it the playground's
 * files as the student edits them.
 */
export function TemplateRunProvider({
  template,
  files,
  children,
}: {
  template: TemplateDef;
  files: TemplateFiles;
  children: ReactNode;
}) {
  const { state, actions } = usePlayground();
  const support = useTemplateSupport();
  const isolated = useCrossOriginIsolation(support?.ok === true);
  const problem: TemplateSupportProblem | null =
    support && !support.ok ? support.problem : isolated === false ? "isolation" : null;
  const sandbox = useTemplateSandbox({
    files,
    editable: state.files,
    enabled: isolated === true,
    // The preview's console goes to the playground's Console section, which
    // starts empty each time the page loads again (like a language preview).
    onConsole: (entries) =>
      actions.addLogs(entries.map((e) => ({ ...e, timestamp: Date.now() }))),
    onPreviewReload: () => actions.clearLogs(),
  });

  // Run (Ctrl/Cmd + Enter, or Refresh) reloads the preview.
  const reload = useEffectEvent(() => sandbox.reloadPreview());
  useEffect(() => {
    if (state.userRunVersion > 0) reload();
  }, [state.userRunVersion]);

  return (
    <TemplateRunContext value={{ template, problem, isolated, sandbox }}>
      {children}
    </TemplateRunContext>
  );
}
