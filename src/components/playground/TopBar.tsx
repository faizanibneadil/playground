"use client";

import { Info, PanelBottom, PanelLeft, PanelRight, Play, Square, X } from "lucide-react";
import { usePlayground } from "@/context/playground-context";
import type { DockId } from "@/lib/layout";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { LanguagePicker } from "./LanguagePicker";
import { PANEL_BUTTON } from "./PanelHeader";
import { ProjectNameField } from "./ProjectNameField";
import { useWorkspace } from "./workspace";

function RunButton() {
  const { run, runner } = useWorkspace();
  const keys = usePlatform() === "mac" ? "⌘ Enter" : "Ctrl Enter";
  const running = runner?.running ?? false;
  return (
    <button
      type="button"
      onClick={running ? runner?.stop : run}
      title={running ? "Stop" : `Run (${keys})`}
      className={cn(
        "mr-1.5 flex h-6 w-15 shrink-0 items-center justify-center gap-1.5 rounded-md text-xs pointer-coarse:h-9 pointer-coarse:w-16 outline-none transition-[filter] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        running
          ? "bg-destructive text-destructive-foreground"
          : "bg-primary text-primary-foreground",
      )}
    >
      {running ? (
        <Square className="size-3 fill-current" />
      ) : (
        <Play className="size-3 fill-current" />
      )}
      {running ? "Stop" : "Run"}
    </button>
  );
}

/** Notifications as VS Code draws them, in the bottom left corner. */
function Toast() {
  const { state, actions } = usePlayground();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-8 left-2 z-50 w-[min(450px,calc(100vw-1rem))]"
    >
      {state.notice && (
        <div className="pointer-events-auto flex min-h-[42px] items-start gap-2.5 rounded-2xl bg-popover py-2.5 pr-1.5 pl-2.5 text-[13px] leading-[22px] text-popover-foreground shadow-pop animate-in fade-in-0 slide-in-from-bottom-2">
          <Info className="mt-[3px] size-4 shrink-0 text-link" />
          <span className="min-w-0 flex-1 break-words">{state.notice.text}</span>
          <button
            type="button"
            onClick={actions.closeNotice}
            aria-label="Close notification"
            title="Close notification"
            className={PANEL_BUTTON}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

const PARTS = [
  {
    dock: "left",
    label: "Side bar",
    icon: PanelLeft,
    fill: { x: 3, y: 3, width: 6, height: 18 },
  },
  {
    dock: "bottom",
    label: "Bottom panel",
    icon: PanelBottom,
    fill: { x: 3, y: 15, width: 18, height: 6 },
  },
  {
    dock: "aux",
    label: "Secondary side bar",
    icon: PanelRight,
    fill: { x: 15, y: 3, width: 6, height: 18 },
  },
] as const satisfies { dock: DockId; [key: string]: unknown }[];

/** VS Code's layout toggles: the icon is filled where a part is open. */
function LayoutToggles() {
  const { layout, panels, isDockOpen, toggleDock } = useWorkspace();
  return PARTS.map(({ dock, label, icon: Icon, fill }) => {
    const on = isDockOpen(dock);
    return (
      <button
        key={dock}
        type="button"
        aria-pressed={on}
        aria-label={label}
        title={`${on ? "Hide" : "Show"} ${label.toLowerCase()}`}
        // Every panel may have been moved out of it.
        disabled={!panels.some(({ id }) => layout.dock[id] === dock)}
        onClick={() => toggleDock(dock)}
        className={PANEL_BUTTON}
      >
        <Icon className="size-4" strokeWidth={1.5}>
          {on && <rect {...fill} fill="currentColor" stroke="none" />}
        </Icon>
      </button>
    );
  });
}

export function TopBar() {
  return (
    // The name is centred on the screen, or in what is left where that is less.
    <header className="grid h-(--topbar) shrink-0 grid-cols-[1fr_minmax(0,min(38vw,37.5rem))_1fr] items-center gap-2 px-1">
      <div className="flex items-center">
        <LanguagePicker />
      </div>
      <ProjectNameField className="h-6 rounded-xl border border-[#c2c2c2] bg-[#ebebeb] text-foreground dark:border-[#454545] dark:bg-[#232323]" />
      <div className="flex items-center justify-end gap-0.5">
        <RunButton />
        <LayoutToggles />
      </div>
      <Toast />
    </header>
  );
}
