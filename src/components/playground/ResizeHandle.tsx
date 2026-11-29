"use client";

import { Separator } from "react-resizable-panels";

import { cn } from "@/lib/utils";

/**
 * Invisible resize target that lives in the gap between two floating
 * panels. There's deliberately no grip/handle drawn — only a thin accent
 * hairline fades in on hover/focus/drag (see `[data-separator]` in
 * globals.css). Double-click resets the neighbouring panels.
 */
export function ResizeHandle({
  direction = "horizontal",
}: {
  direction?: "horizontal" | "vertical";
}) {
  return (
    <Separator
      className={cn(
        "shrink-0",
        direction === "horizontal"
          ? "w-1.5 cursor-col-resize"
          : "h-1.5 cursor-row-resize",
      )}
    />
  );
}
