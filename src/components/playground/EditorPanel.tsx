"use client";

import { ChevronRight, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { Fragment, useRef } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath, monacoLanguageForPath } from "@/lib/languages";
import { SHORTCUT_GROUPS } from "@/lib/shortcuts";
import { BrandMark } from "./BrandMark";
import type { CodeEditorHandle } from "./CodeEditor";
import { FileTabs } from "./FileTabs";
import { PANEL_BUTTON, PanelHeader } from "./PanelHeader";
import { ShortcutKeys } from "./ShortcutKeys";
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
  const { fontSize, zoomFont, wordWrap, setWordWrap, mode } = useWorkspace();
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
            <span className="flex min-w-0 items-center truncate px-2.5 text-[13px] text-muted-foreground">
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

      {activePath && mode !== "pair" && <Breadcrumbs path={activePath} />}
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
          <Watermark />
        )}
      </div>
    </section>
  );
}

/** Where the open file is. */
function Breadcrumbs({ path }: { path: string }) {
  const folders = path.split("/");
  const name = folders.pop();
  return (
    <p
      title={path}
      className="flex h-5.5 shrink-0 items-center gap-1 overflow-hidden px-4 text-[13px] whitespace-nowrap text-muted-foreground"
    >
      {folders.map((folder, i) => (
        <Fragment key={folders.slice(0, i + 1).join("/")}>
          <span className="truncate">{folder}</span>
          <ChevronRight className="size-3.5 shrink-0" />
        </Fragment>
      ))}
      <LanguageIcon {...iconForPath(path)} className="size-4 text-[8px]" />
      <span className="truncate">{name}</span>
    </p>
  );
}

/** Shown while no file is open, as in VS Code. */
function Watermark() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 overflow-hidden p-4">
      <BrandMark className="size-24 rounded-[20px] bg-foreground/5 bg-none text-4xl text-foreground/15" />
      <dl className="grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-2.5 text-[13px] text-muted-foreground">
        {SHORTCUT_GROUPS[0].items.map((s) => (
          <Fragment key={s.action}>
            <dt className="text-right">{s.action}</dt>
            <dd>
              <ShortcutKeys shortcut={s} />
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}
