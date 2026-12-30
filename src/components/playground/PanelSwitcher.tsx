"use client";

import { usePlayground } from "@/context/playground-context";
import { cn } from "@/lib/utils";
import { type PanelInfo, useWorkspace } from "./workspace";

/** Opens the panel, or closes it when it is already on screen. */
function useToggles() {
  const { state } = usePlayground();
  const { panels, isVisible, open, close } = useWorkspace();
  const hasErrors = state.logs.some((l) => l.level === "error");
  return panels.map((panel: PanelInfo) => {
    const on = isVisible(panel.id);
    return {
      ...panel,
      on,
      /** An error is waiting in the closed console. */
      alert: panel.id === "console" && hasErrors && !on,
      toggle: () => (on ? close(panel.id) : open(panel.id)),
    };
  });
}

const DOT =
  "absolute top-1 right-1 size-2 rounded-full bg-destructive ring-2 ring-background";

/** Top bar: one icon per panel, filled in while the panel is on screen. */
export function PanelSwitcher() {
  return (
    <fieldset aria-label="Panels" className="flex shrink-0 items-center gap-0.5">
      {useToggles().map(({ id, label, icon: Icon, on, alert, toggle }) => (
        <button
          key={id}
          type="button"
          aria-pressed={on}
          aria-label={alert ? `${label}, has errors` : label}
          title={on ? `Close ${label}` : `Open ${label}`}
          onClick={toggle}
          className={cn(
            "relative flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium outline-none min-[1360px]:px-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            on
              ? "bg-foreground/8 text-foreground"
              : "text-muted-foreground hover:bg-foreground/6 hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
          <span className="max-[1359px]:hidden">{label}</span>
          {alert && <span className={DOT} />}
        </button>
      ))}
    </fieldset>
  );
}

/** Phones: the same switches along the bottom, within reach of the thumb. */
export function PanelDock() {
  return (
    <fieldset
      aria-label="Panels"
      className="flex shrink-0 justify-center border-t border-border px-1 pb-[env(safe-area-inset-bottom)]"
    >
      {useToggles().map(({ id, label, icon: Icon, on, alert, toggle }) => (
        <button
          key={id}
          type="button"
          aria-pressed={on}
          aria-label={alert ? `${label}, has errors` : label}
          onClick={toggle}
          className={cn(
            "relative flex h-13 max-w-20 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            on ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
          {on && <span className="text-[11px] leading-none font-medium">{label}</span>}
          {alert && <span className={cn(DOT, "right-[calc(50%-14px)]")} />}
        </button>
      ))}
    </fieldset>
  );
}
