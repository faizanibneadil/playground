"use client";

import { ChevronRight, FileCode2, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { usePlayground } from "@/context/playground-context";
import { monacoLanguageForPath } from "@/lib/languages";
import { cn } from "@/lib/utils";
import type { CodeEditorHandle } from "./CodeEditor";
import { PanelClose } from "./PanelClose";
import { PanelMaximize } from "./PanelMaximize";

// Monaco is the heaviest dependency here — loaded lazily,
// client-side only.
const CodeEditor = dynamic(() => import("./CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
      Loading editor…
    </div>
  ),
});

const TOOL =
  "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/** Languages Monaco ships a built-in document formatter for. */
const MONACO_FORMATTABLE = new Set([
  "javascript",
  "typescript",
  "html",
  "css",
  "scss",
  "less",
  "json",
]);

export function EditorPanel() {
  const { state, actions } = usePlayground();
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const { activePath } = state;
  const canFormat = activePath
    ? MONACO_FORMATTABLE.has(monacoLanguageForPath(activePath))
    : false;

  return (
    <section className="flex h-full min-w-0 flex-col bg-editor" aria-label="Editor">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-border bg-panel pr-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1 px-3 font-mono text-[11px] text-muted-foreground">
          {activePath ? (
            activePath.split("/").map((part, i, all) => (
              <span
                key={all.slice(0, i + 1).join("/")}
                className="flex min-w-0 items-center gap-1"
              >
                {i > 0 && <ChevronRight className="size-3 shrink-0 opacity-60" />}
                <span
                  className={cn("truncate", i === all.length - 1 && "text-foreground")}
                >
                  {part}
                </span>
              </span>
            ))
          ) : (
            <span>No file open</span>
          )}
        </div>
        <button
          type="button"
          className={cn(TOOL, "w-7 justify-center px-0")}
          onClick={() => void editorRef.current?.format()}
          disabled={!canFormat}
          title={
            canFormat
              ? "Format document (Shift+Alt+F)"
              : "No built-in formatter for this file type"
          }
          aria-label="Format document"
        >
          <Sparkles className="size-3.5" />
        </button>
        <PanelMaximize id="editor" />
        <PanelClose id="editor" />
      </div>

      <div className="relative min-h-0 flex-1">
        {activePath ? (
          <div className="absolute inset-0">
            <CodeEditor
              ref={editorRef}
              files={state.files}
              activePath={activePath}
              onChange={(path, value) => actions.setFileContent(path, value)}
            />
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <FileCode2 className="size-6 opacity-50" />
            Open a file from the Files panel
          </div>
        )}
      </div>
    </section>
  );
}
