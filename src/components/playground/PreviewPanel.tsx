"use client";

import { Globe, Play } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { type ConsoleLogEntry, usePlayground } from "@/context/playground-context";
import { buildPreviewDocument } from "@/lib/preview-document";
import { cn } from "@/lib/utils";

const AUTO_RUN_DEBOUNCE_MS = 500;
const LOG_LEVELS: ReadonlySet<string> = new Set(["log", "info", "warn", "error"]);

interface PreviewState {
  srcDoc: string;
  /** Used as the iframe `key` so every run gets a brand-new browsing context. */
  version: number;
}

interface ConsoleBridgeMessage {
  __playgroundConsole?: boolean;
  level?: string;
  message?: unknown;
}

export function PreviewPanel() {
  const { state, actions } = usePlayground();
  const { files, runVersion } = state;
  const [autoRun, setAutoRun] = useState(true);
  const [preview, setPreview] = useState<PreviewState>({ srcDoc: "", version: 0 });
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isFirstRun = useRef(true);

  // Effect Events always read the latest props/state without becoming effect dependencies.
  const rebuildPreview = useEffectEvent(() => {
    actions.clearLogs();
    setPreview({
      srcDoc: buildPreviewDocument(files.html, files.css, files.js),
      version: runVersion,
    });
  });

  const requestRun = useEffectEvent(() => {
    void actions.refresh();
  });

  const handleConsoleMessage = useEffectEvent(
    (event: MessageEvent<ConsoleBridgeMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data?.__playgroundConsole) return;
      if (typeof data.level !== "string" || !LOG_LEVELS.has(data.level)) return;
      actions.addLog({
        level: data.level as ConsoleLogEntry["level"],
        message: typeof data.message === "string" ? data.message : String(data.message),
        timestamp: Date.now(),
      });
    },
  );

  // Rebuild whenever a run is requested (mount, hydration, Reset, Run, auto-run).
  // biome-ignore lint/correctness/useExhaustiveDependencies: runVersion is the trigger; rebuildPreview is an Effect Event.
  useEffect(() => {
    rebuildPreview();
  }, [runVersion]);

  // Debounced auto-run. The first render is skipped: the effect above already does the initial build.
  // biome-ignore lint/correctness/useExhaustiveDependencies: file contents are the triggers; requestRun is an Effect Event.
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    if (!autoRun) return;
    const timer = setTimeout(requestRun, AUTO_RUN_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [files.html, files.css, files.js, autoRun]);

  useEffect(() => {
    const listener = (event: MessageEvent<ConsoleBridgeMessage>) =>
      handleConsoleMessage(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel pr-1.5 pl-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden items-center gap-1.5 sm:flex" aria-hidden>
            <span className="size-2.5 rounded-full bg-[#ff5f57]/90" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
            <span className="size-2.5 rounded-full bg-[#28c840]/90" />
          </div>
          <div className="flex h-7 min-w-0 items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 text-[11px] text-muted-foreground">
            <Globe className="size-3 shrink-0" />
            <span className="truncate">Preview</span>
            <span
              className={cn(
                "ml-0.5 size-1.5 shrink-0 rounded-full",
                autoRun
                  ? "bg-success shadow-[0_0_0_3px] shadow-success/20"
                  : "bg-muted-foreground/50",
              )}
              title={autoRun ? "Live — updates as you type" : "Auto-run is off"}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Label
            htmlFor="auto-run"
            className="gap-2 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            Auto-run
            <Switch
              id="auto-run"
              checked={autoRun}
              onCheckedChange={(checked) => setAutoRun(checked === true)}
            />
          </Label>
          <button
            type="button"
            onClick={requestRun}
            title="Run preview"
            aria-label="Run preview"
            className="flex h-7 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition-[background-color,transform] hover:bg-primary/90 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring outline-none"
          >
            <Play className="size-3 fill-current" />
            Run
          </button>
        </div>
      </div>
      {/* Absolute fill gives the iframe a definite size everywhere (desktop panels + mobile). */}
      <div className="relative min-h-0 flex-1 bg-white">
        <iframe
          key={preview.version}
          ref={iframeRef}
          title="Live preview"
          className="absolute inset-0 size-full border-0 bg-white"
          sandbox="allow-scripts allow-modals allow-forms allow-popups"
          srcDoc={preview.srcDoc}
        />
      </div>
    </div>
  );
}
