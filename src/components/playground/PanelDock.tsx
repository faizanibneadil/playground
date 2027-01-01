"use client";

import { usePlayground } from "@/context/playground-context";
import { cn } from "@/lib/utils";
import { useWorkspace } from "./workspace";

/** Phones: one switch per panel along the bottom, within reach of the thumb. */
export function PanelDock() {
  const { state } = usePlayground();
  const { panels, isVisible, open, close } = useWorkspace();
  const hasErrors = state.logs.some((l) => l.level === "error");
  return (
    <fieldset
      aria-label="Panels"
      className="flex shrink-0 justify-center border-t border-border bg-background px-1 pb-[env(safe-area-inset-bottom)]"
    >
      {panels.map(({ id, label, icon: Icon }) => {
        const on = isVisible(id);
        // An error is waiting in the closed console.
        const alert = id === "console" && hasErrors && !on;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            aria-label={alert ? `${label}, has errors` : label}
            onClick={() => (on ? close(id) : open(id))}
            className={cn(
              "relative flex h-13 max-w-20 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              on
                ? "text-foreground shadow-[inset_0_2px_0_var(--primary)]"
                : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" strokeWidth={1.75} />
            {on && <span className="text-[11px] leading-none">{label}</span>}
            {alert && (
              <span className="absolute top-1 right-[calc(50%-14px)] size-2 rounded-full bg-destructive ring-2 ring-background" />
            )}
          </button>
        );
      })}
    </fieldset>
  );
}
