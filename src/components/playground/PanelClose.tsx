"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PANELS, type PanelId, useWorkspace } from "./workspace";

/** The X in a panel's header — collapses the panel to its rail (click the rail to reopen). */
export function PanelClose({ id, className }: { id: PanelId; className?: string }) {
  const { close, compact } = useWorkspace();
  // Phones keep every panel open (swipe between them): nothing to close.
  if (compact) return null;
  const label = PANELS.find((p) => p.id === id)?.label ?? id;
  return (
    <button
      type="button"
      onClick={() => close(id)}
      title={`Close ${label}`}
      aria-label={`Close ${label} panel`}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <X className="size-3.5" />
    </button>
  );
}
