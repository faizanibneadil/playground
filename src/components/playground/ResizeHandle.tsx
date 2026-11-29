"use client";

import { Separator } from "react-resizable-panels";

import { cn } from "@/lib/utils";

/**
 * The 1px border between two flush panels doubles as the resize target —
 * no gap and no grip. Its hit area is widened invisibly by the Group's
 * `resizeTargetMinimumSize`; it turns accent-coloured on hover/drag (see
 * `[data-separator]` in globals.css). Double-click resets the sizes.
 */
export function ResizeHandle({
  direction = "horizontal",
}: {
  direction?: "horizontal" | "vertical";
}) {
  return (
    <Separator className={cn("shrink-0", direction === "horizontal" ? "w-px" : "h-px")} />
  );
}
