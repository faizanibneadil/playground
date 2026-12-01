"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PANELS, type PanelId, useWorkspace } from "./workspace";

/** Header button: makes the panel as wide as the screen, or restores it. */
export function PanelMaximize({ id, className }: { id: PanelId; className?: string }) {
  const { isMaximized, toggleMaximize } = useWorkspace();
  const label = PANELS.find((p) => p.id === id)?.label ?? id;
  const max = isMaximized(id);
  const Icon = max ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      onClick={() => toggleMaximize(id)}
      aria-pressed={max}
      title={max ? `Restore ${label} width` : `Full-screen width for ${label}`}
      aria-label={max ? `Restore ${label} panel width` : `Maximize ${label} panel`}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}
