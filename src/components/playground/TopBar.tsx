"use client";

import { Codicon } from "@/components/icons/Codicon";
import { usePlayground } from "@/context/playground-context";
import type { DockId } from "@/lib/layout";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { LanguagePicker } from "./LanguagePicker";
import { PanelButton } from "./PanelButton";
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
      <Codicon name={running ? "debug-stop" : "play"} className="text-sm leading-none" />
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
          <Codicon name="info" className="mt-[3px] text-link" />
          <span className="min-w-0 flex-1 break-words">{state.notice.text}</span>
          <PanelButton
            icon="close"
            label="Close notification"
            onClick={actions.closeNotice}
          />
        </div>
      )}
    </div>
  );
}

const PARTS = [
  { dock: "left", label: "Side bar", icon: "layout-sidebar-left" },
  { dock: "bottom", label: "Bottom panel", icon: "layout-panel" },
  { dock: "aux", label: "Secondary side bar", icon: "layout-sidebar-right" },
] as const satisfies { dock: DockId; [key: string]: unknown }[];

/** VS Code's layout toggles: the icon is filled where a part is open. */
function LayoutToggles() {
  const { layout, panels, isDockOpen, toggleDock } = useWorkspace();
  return PARTS.map(({ dock, label, icon }) => {
    const on = isDockOpen(dock);
    return (
      <PanelButton
        key={dock}
        icon={on ? icon : `${icon}-off`}
        label={label}
        aria-pressed={on}
        // Every panel may have been moved out of it.
        disabled={!panels.some(({ id }) => layout.dock[id] === dock)}
        onClick={() => toggleDock(dock)}
      />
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
      <div className="flex items-center justify-end gap-1">
        <RunButton />
        <LayoutToggles />
      </div>
      <Toast />
    </header>
  );
}
