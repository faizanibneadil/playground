"use client";

import { FileCode2, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { usePlayground } from "@/context/playground-context";
import { monacoLanguageForPath } from "@/lib/languages";
import type { CodeEditorHandle } from "./CodeEditor";
import { FileTabs } from "./FileTabs";
import { PANEL_BUTTON, PanelHeader } from "./PanelHeader";
import { useWorkspace } from "./workspace";

// Monaco is the heaviest dependency here — loaded lazily,
// client-side only.
const CodeEditor = dynamic(() => import("./CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
      Loading editor…
    </div>
  ),
});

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
  const { fontSize, zoomFont, wordWrap, setWordWrap } = useWorkspace();
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const { activePath } = state;
  const canFormat = activePath
    ? MONACO_FORMATTABLE.has(monacoLanguageForPath(activePath))
    : false;

  return (
    <section className="flex h-full min-w-0 flex-col bg-editor" aria-label="Editor">
      <PanelHeader
        id="editor"
        lead={
          state.openTabs.length > 0 ? (
            <FileTabs />
          ) : (
            <span className="min-w-0 flex-1 truncate px-2 text-[13px] text-muted-foreground">
              No file open
            </span>
          )
        }
      >
        {canFormat && (
          <button
            type="button"
            className={PANEL_BUTTON}
            onClick={() => void editorRef.current?.format()}
            title="Format document (Shift+Alt+F)"
            aria-label="Format document"
          >
            <Sparkles className="size-4" />
          </button>
        )}
      </PanelHeader>

      <div className="relative min-h-0 flex-1">
        {activePath ? (
          <div className="absolute inset-0">
            <CodeEditor
              ref={editorRef}
              files={state.files}
              filesRevision={state.filesRevision}
              activePath={activePath}
              fontSize={fontSize}
              onZoom={zoomFont}
              wordWrap={wordWrap}
              onWordWrap={setWordWrap}
              onChange={(path, value) => actions.setFileContent(path, value)}
            />
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[13px] text-muted-foreground">
            <FileCode2 className="size-6 opacity-50" />
            Open a file from the Files panel
          </div>
        )}
      </div>
    </section>
  );
}
