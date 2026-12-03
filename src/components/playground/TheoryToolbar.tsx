"use client";

import { FoldHorizontal, UnfoldHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type TheoryWidth = "default" | "wide";

const WIDTH_KEY = "playground:theory-width";

/** The page width last picked in this browser (a viewing preference). */
export function loadTheoryWidth(): TheoryWidth {
  try {
    return window.localStorage.getItem(WIDTH_KEY) === "wide" ? "wide" : "default";
  } catch {
    return "default";
  }
}

export function saveTheoryWidth(width: TheoryWidth) {
  try {
    window.localStorage.setItem(WIDTH_KEY, width);
  } catch {
    // Storage unavailable (private mode…) — the choice lasts for this visit.
  }
}

export function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors",
        "hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1",
        active && "bg-accent text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Floating toolbar pinned near the bottom of the Theory panel, centred
 * horizontally. It does not move with the content.
 */
export function TheoryToolbar({
  width,
  onWidthChange,
  children,
}: {
  width: TheoryWidth;
  onWidthChange: (width: TheoryWidth) => void;
  children?: ReactNode;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Theory page"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-border bg-popover p-1 shadow-lg"
    >
      <ToolbarButton
        label="Default width"
        active={width === "default"}
        onClick={() => onWidthChange("default")}
      >
        <FoldHorizontal className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Wide page"
        active={width === "wide"}
        onClick={() => onWidthChange("wide")}
      >
        <UnfoldHorizontal className="size-4" />
      </ToolbarButton>
      {children}
    </div>
  );
}
