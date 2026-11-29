"use client";

import {
  ChevronRight,
  CircleAlert,
  CircleX,
  Info,
  type LucideIcon,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { usePlayground } from "@/context/playground-context";
import { cn } from "@/lib/utils";

const LEVEL_STYLES: Record<string, string> = {
  log: "text-foreground",
  info: "text-css-accent",
  warn: "bg-warning/10 text-warning",
  error: "bg-destructive/10 text-destructive",
};

const LEVEL_ICON: Record<string, LucideIcon> = {
  log: ChevronRight,
  info: Info,
  warn: CircleAlert,
  error: CircleX,
};

export function ConsolePanel() {
  const { state, actions } = usePlayground();
  const { logs } = state;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally re-runs on every new log line, to scroll to the newest entry.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  return (
    <div className="flex h-full flex-col bg-editor">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-panel pr-1.5 pl-3">
        <span className="flex items-center gap-2 text-xs font-medium text-foreground/90">
          <SquareTerminal className="size-3.5 text-muted-foreground" />
          Console
          {logs.length > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-px font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
              {logs.length}
            </span>
          )}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 px-2"
          title="Clear console"
          onClick={() => actions.clearLogs()}
          disabled={logs.length === 0}
        >
          <Trash2 className="size-3.5" />
          <span className="hidden sm:inline">Clear</span>
        </Button>
      </div>
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto py-1 font-mono text-[12px] leading-5"
      >
        {logs.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center font-sans">
            <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-panel text-muted-foreground shadow-xs">
              <SquareTerminal className="size-4" />
            </span>
            <p className="text-xs text-muted-foreground">
              Console output from your JavaScript will show up here.
            </p>
          </div>
        )}
        {logs.map((entry) => {
          const Icon = LEVEL_ICON[entry.level] ?? ChevronRight;
          return (
            <div
              key={entry.id}
              className={cn(
                "flex items-start gap-2 border-b border-border/60 px-3 py-1 last:border-0",
                LEVEL_STYLES[entry.level] ?? "text-foreground",
              )}
            >
              <Icon
                className={cn(
                  "mt-[3px] size-3.5 shrink-0 select-none",
                  entry.level === "log" && "text-muted-foreground",
                )}
              />
              <span className="min-w-0 whitespace-pre-wrap break-words">
                {entry.message}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
