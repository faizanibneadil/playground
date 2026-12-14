"use client";

import { Lock, LockOpen, Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PANELS, type PanelId, useWorkspace } from "./workspace";

const BUTTON =
  "flex size-7 shrink-0 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Header buttons: maximize (panel as wide as the screen) / restore, and —
 * only while maximized, right before it — lock / unlock. Locking stops the
 * workspace from scrolling sideways; the panel itself still scrolls. Leaving
 * full screen unlocks automatically.
 */
export function PanelMaximize({ id, className }: { id: PanelId; className?: string }) {
  const { isMaximized, toggleMaximize, isLocked, toggleLock, compact } = useWorkspace();
  // Phones: every panel already is exactly as wide as the screen.
  if (compact) return null;
  const label = PANELS.find((p) => p.id === id)?.label ?? id;
  const max = isMaximized(id);
  const locked = isLocked(id);
  const Icon = max ? Minimize2 : Maximize2;
  return (
    <>
      {max && (
        <button
          type="button"
          onClick={() => toggleLock(id)}
          aria-pressed={locked}
          title={
            locked
              ? `Unlock ${label} (allow sideways scrolling)`
              : `Lock ${label} in place`
          }
          aria-label={locked ? `Unlock ${label} panel` : `Lock ${label} panel`}
          className={cn(
            BUTTON,
            locked
              ? "bg-primary/12 text-primary hover:bg-primary/20"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          {locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
        </button>
      )}
      <button
        type="button"
        onClick={() => toggleMaximize(id)}
        aria-pressed={max}
        title={max ? `Restore ${label} width` : `Full-screen width for ${label}`}
        aria-label={max ? `Restore ${label} panel width` : `Maximize ${label} panel`}
        className={cn(
          BUTTON,
          "text-muted-foreground hover:bg-accent hover:text-foreground",
          className,
        )}
      >
        <Icon className="size-3.5" />
      </button>
    </>
  );
}
