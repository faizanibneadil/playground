"use client";

import dynamic from "next/dynamic";
import { PanelHeader } from "./PanelHeader";

// BlockNote only loads once the Theory panel is open.
const TheoryPanel = dynamic(
  () => import("./TheoryPanel").then((mod) => mod.TheoryPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
        Loading editor…
      </div>
    ),
  },
);

/** Lesson notes (rich text) — its own panel. */
export function TheoryCard() {
  return (
    <section className="flex h-full flex-col" aria-label="Theory">
      <PanelHeader id="theory" />
      <div className="min-h-0 flex-1">
        <TheoryPanel />
      </div>
    </section>
  );
}
