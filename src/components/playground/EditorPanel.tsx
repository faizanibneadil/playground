"use client";

import { Settings2, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { type FileKey, usePlayground } from "@/context/playground-context";
import type { EditorLanguage } from "@/lib/format-code";
import { cn } from "@/lib/utils";
import type { CodeEditorHandle } from "./CodeEditor";

// CodeMirror (language packages, the VS Code theme, Prettier's parsers)
// is one of the heaviest dependencies in this app. Loading it lazily,
// client-side only, keeps it out of the initial JS the browser has to
// parse before anything on screen is interactive.
const CodeEditor = dynamic(() => import("./CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
      Loading editor…
    </div>
  ),
});

const FILE_TABS: {
  key: FileKey;
  label: string;
  language: EditorLanguage;
  dotClass: string;
}[] = [
  { key: "html", label: "index.html", language: "html", dotClass: "bg-html-accent" },
  { key: "css", label: "style.css", language: "css", dotClass: "bg-css-accent" },
  { key: "js", label: "script.js", language: "javascript", dotClass: "bg-js-accent" },
];

export function EditorPanel() {
  const { state, actions } = usePlayground();
  const { activeFile, files } = state;
  const [lineWrap, setLineWrap] = useState(true);

  const editorRefs = useRef<Partial<Record<FileKey, CodeEditorHandle | null>>>({});

  return (
    <section className="flex h-full min-w-0 flex-col bg-editor">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-panel px-1.5">
        <div
          className="flex h-full min-w-0 items-center gap-0.5 overflow-x-auto"
          role="tablist"
        >
          {FILE_TABS.map((tab) => {
            const isActive = tab.key === activeFile;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  actions.setActiveFile(tab.key);
                  requestAnimationFrame(() => editorRefs.current[tab.key]?.refresh());
                }}
                className={cn(
                  "relative flex h-8 shrink-0 items-center gap-2 rounded-lg border border-transparent px-3 text-xs font-medium text-muted-foreground outline-none transition-colors",
                  "hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                  isActive &&
                    "border-border bg-editor text-foreground shadow-xs hover:bg-editor",
                )}
              >
                <span
                  className={cn(
                    "size-2 rounded-full transition-opacity",
                    tab.dotClass,
                    !isActive && "opacity-60",
                  )}
                />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => editorRefs.current[activeFile]?.format()}
            title="Format document (Shift+Alt+F)"
            aria-label="Format document"
            className="hidden h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:flex"
          >
            <Sparkles className="size-3.5" />
            Format
          </button>
          <Popover>
            <PopoverTrigger
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground data-[popup-open]:bg-accent data-[popup-open]:text-foreground"
              title="Editor settings"
            >
              <Settings2 className="size-3.5" />
            </PopoverTrigger>
            <PopoverContent className="w-60">
              <p className="px-2 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Editor
              </p>
              <button
                type="button"
                onClick={() => editorRefs.current[activeFile]?.format()}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-accent"
              >
                <Sparkles className="size-3.5 text-muted-foreground" />
                Format document
                <kbd className="ml-auto rounded border border-border bg-muted px-1 font-sans text-[10px] text-muted-foreground">
                  ⇧⌥F
                </kbd>
              </button>
              <div className="my-1 h-px bg-border" />
              <Label
                htmlFor="line-wrap"
                className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent"
              >
                Line wrap
                <Switch
                  id="line-wrap"
                  checked={lineWrap}
                  onCheckedChange={(checked) => setLineWrap(checked)}
                />
              </Label>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        {FILE_TABS.map((tab) => (
          <div
            key={tab.key}
            className={cn(
              "absolute inset-0",
              tab.key === activeFile ? "block" : "hidden",
            )}
          >
            <CodeEditor
              ref={(handle) => {
                editorRefs.current[tab.key] = handle;
              }}
              language={tab.language}
              value={files[tab.key]}
              onChange={(value) => actions.setFileContent(tab.key, value)}
              lineWrap={lineWrap}
              className="h-full"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
