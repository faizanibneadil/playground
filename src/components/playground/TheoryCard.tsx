"use client";

import { BookOpen } from "lucide-react";
import dynamic from "next/dynamic";
import { usePlayground } from "@/context/playground-context";
import { PanelClose } from "./PanelClose";
import { PanelMaximize } from "./PanelMaximize";

// BlockNote only loads once the Theory panel is open.
const TheoryPanel = dynamic(
  () => import("./TheoryPanel").then((mod) => mod.TheoryPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Loading editor…
      </div>
    ),
  },
);

/** Lesson notes (rich text) — its own panel next to AI Chat. */
export function TheoryCard() {
  const { isReadOnly } = usePlayground();
  return (
    <section className="flex h-full flex-col" aria-label="Theory">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-2 pl-3">
        <span className="flex size-6 items-center justify-center rounded-md bg-css-accent/12 text-css-accent">
          <BookOpen className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">Theory</span>
        {isReadOnly && (
          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] text-muted-foreground">
            Read only
          </span>
        )}
        <span className="flex-1" />
        <PanelMaximize id="theory" />
        <PanelClose id="theory" />
      </div>
      <div className="min-h-0 flex-1">
        <TheoryPanel />
      </div>
    </section>
  );
}
