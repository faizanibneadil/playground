"use client";

import { ChevronRight, FileCode2, Settings2, Sparkles, WrapText } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { usePlayground } from "@/context/playground-context";
import { prettierParserFor } from "@/lib/format-code";
import { cn } from "@/lib/utils";
import type { CodeEditorHandle } from "./CodeEditor";

// Monaco and Prettier are the heaviest dependencies here — loaded lazily,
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

export function EditorPanel() {
  const { state, actions } = usePlayground();
  const [lineWrap, setLineWrap] = useState(true);
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const { activePath } = state;
  const canFormat = activePath ? prettierParserFor(activePath) !== null : false;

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
          className={TOOL}
          onClick={() => editorRef.current?.format()}
          disabled={!canFormat}
          title={
            canFormat
              ? "Format document (Shift+Alt+F)"
              : "No formatter for this file type"
          }
        >
          <Sparkles className="size-3.5" />
          Format
        </button>
        <Popover>
          <PopoverTrigger
            className={cn(TOOL, "w-7 justify-center px-0 data-[popup-open]:bg-accent")}
            title="Editor settings"
            aria-label="Editor settings"
          >
            <Settings2 className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent className="w-56 p-1.5" sideOffset={6}>
            <Label
              htmlFor="line-wrap"
              className="flex items-center justify-between rounded-md px-2.5 py-2 hover:bg-accent"
            >
              <span className="flex items-center gap-2">
                <WrapText className="size-3.5 text-muted-foreground" />
                Line wrap
              </span>
              <Switch
                id="line-wrap"
                checked={lineWrap}
                onCheckedChange={(checked) => setLineWrap(checked)}
              />
            </Label>
          </PopoverContent>
        </Popover>
      </div>

      <div className="relative min-h-0 flex-1">
        {activePath ? (
          <div className="absolute inset-0">
            <CodeEditor
              ref={editorRef}
              files={state.files}
              activePath={activePath}
              onChange={(path, value) => actions.setFileContent(path, value)}
              lineWrap={lineWrap}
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
