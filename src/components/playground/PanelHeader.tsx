"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Check,
  Ellipsis,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Square,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { usePlayground } from "@/context/playground-context";
import { DOCK_IDS, type DockId, dockOf, type PanelId } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { DOCK_LABELS, useDockTabs, useWorkspace } from "./workspace";

/** An icon button in a panel's header. */
export const PANEL_BUTTON =
  "flex size-6 shrink-0 items-center justify-center rounded-md text-foreground outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40 pointer-coarse:size-9";

/** A tab as in VS Code: full height, a line between tabs, and the open one in
 * the colour of what is under it with the accent line on top. */
export const TAB =
  "relative flex h-full items-center border-r border-border text-[13px] outline-none";
export const TAB_ACTIVE =
  "bg-(--surface) text-foreground shadow-[inset_0_1px_0_var(--primary)] dark:text-white";
export const TAB_INACTIVE =
  "text-muted-foreground hover:bg-(--surface) hover:text-foreground";

const DOCK_ICONS: Record<DockId, typeof PanelLeft> = {
  left: PanelLeft,
  main: Square,
  mainBelow: PanelBottom,
  rightBelow: PanelBottom,
  right: PanelRight,
  bottom: PanelBottom,
};

const MENU_ITEM =
  "flex h-6.5 cursor-default items-center gap-2.5 rounded-sm px-2 pointer-coarse:h-10 text-[13px] outline-none select-none data-highlighted:bg-primary data-highlighted:text-primary-foreground data-highlighted:[&_svg]:text-primary-foreground";

/** Every panel's top row: its name (drag it to move the panel), the tabs of
 * the panels sharing its place, its own tools, then arrange and close. */
export function PanelHeader({
  id,
  lead,
  children,
}: {
  id: PanelId;
  /** Shown after the name and takes the free width (the editor's files). */
  lead?: ReactNode;
  /** The panel's own tools. */
  children?: ReactNode;
}) {
  const ws = useWorkspace();
  const tabs = useDockTabs(id);
  const { state } = usePlayground();
  const hasErrors = state.logs.some((l) => l.level === "error");
  const label = ws.panels.find((p) => p.id === id)?.label ?? id;
  const phone = ws.mode === "pair";
  const maximized = ws.maximized === id;

  /** A press that moves is a drag; a press that doesn't selects the tab. */
  function startDrag(e: React.PointerEvent, panel: PanelId) {
    if (phone || e.button !== 0) return;
    const { clientX, clientY } = e;
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 6) return;
      stop();
      ws.setDragging(panel);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  return (
    // The line under the tabs is a shadow, so the open tab can cover it.
    <header className="flex h-[35px] shrink-0 items-center gap-0.5 bg-background pr-1.5 shadow-[inset_0_-1px_0_var(--border)] pointer-coarse:h-11 pointer-coarse:pr-1">
      <div
        className={cn(
          "flex h-full items-center",
          !lead && "min-w-0 flex-1 overflow-hidden",
        )}
      >
        {/* A phone can't drag, and the open files already say "editor". */}
        {(phone && lead ? [] : tabs).map(({ id: tab, label: name, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={tabs.length > 1 ? active : undefined}
              aria-label={
                tab === "console" && hasErrors && !active ? `${name}, has errors` : name
              }
              title={phone ? name : `${name} (drag onto another panel to join it)`}
              onPointerDown={(e) => startDrag(e, tab)}
              onClick={() => !active && ws.open(tab)}
              className={cn(
                TAB,
                "min-w-7 justify-center gap-1.5 px-2.5 @max-[26rem]:px-1.5 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
                !phone && "cursor-grab touch-none",
                // In the editor the open file is the open tab.
                lead && active ? "text-foreground" : active ? TAB_ACTIVE : TAB_INACTIVE,
              )}
            >
              <Icon className="size-4 shrink-0" />
              {(!lead || tabs.length > 1) && (
                <span
                  className={cn(
                    "truncate",
                    // Icons alone when the panel is narrow.
                    lead
                      ? "@max-[36rem]:hidden"
                      : active
                        ? "@max-[13rem]:hidden"
                        : "@max-[26rem]:hidden",
                  )}
                >
                  {name}
                </span>
              )}
              {tab === "console" && hasErrors && !active && (
                <span className="absolute top-1.5 right-1 size-1.5 rounded-full bg-destructive" />
              )}
            </button>
          );
        })}
      </div>
      {lead}
      {children}
      {!phone && (
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Arrange ${label}`}
            title="Move or maximize"
            className={PANEL_BUTTON}
          >
            <Ellipsis className="size-4" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" sideOffset={4} className="z-50 outline-none">
              <Menu.Popup className="min-w-48 rounded-xl bg-popover p-1 text-popover-foreground shadow-pop outline-none">
                <Menu.Item className={MENU_ITEM} onClick={() => ws.toggleMaximize(id)}>
                  {maximized ? (
                    <Minimize2 className="size-4 text-muted-foreground" />
                  ) : (
                    <Maximize2 className="size-4 text-muted-foreground" />
                  )}
                  {maximized ? "Restore size" : "Fill the workspace"}
                </Menu.Item>
                <div className="my-1 h-px bg-border" />
                {/* A narrow header can't show this many tabs. */}
                {tabs.length > 3 && (
                  <>
                    {tabs.map(({ id: tab, label: name, icon: Icon }) => (
                      <Menu.Item
                        key={tab}
                        className={MENU_ITEM}
                        onClick={() => ws.open(tab)}
                      >
                        <Icon className="size-4 text-muted-foreground" />
                        Show {name}
                      </Menu.Item>
                    ))}
                    <div className="my-1 h-px bg-border" />
                  </>
                )}
                {DOCK_IDS.filter(
                  (d) => ws.mode === "columns" || !d.endsWith("Below"),
                ).map((dock) => {
                  const Icon = DOCK_ICONS[dock];
                  const name =
                    ws.mode === "stacked" && dock === "right"
                      ? "middle"
                      : DOCK_LABELS[dock].toLowerCase();
                  return (
                    <Menu.Item
                      key={dock}
                      className={MENU_ITEM}
                      onClick={() => ws.move(id, dock)}
                    >
                      <Icon className="size-4 text-muted-foreground" />
                      Move to {name}
                      {dockOf(ws.layout, id, ws.mode) === dock && (
                        <Check aria-label="Current place" className="ml-auto size-4" />
                      )}
                    </Menu.Item>
                  );
                })}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
      {maximized && (
        <button
          type="button"
          onClick={() => ws.toggleMaximize(id)}
          aria-label="Restore size"
          title="Restore size"
          className={PANEL_BUTTON}
        >
          <Minimize2 className="size-4" />
        </button>
      )}
      <button
        type="button"
        onClick={() => ws.close(id)}
        aria-label={`Close ${label}`}
        title={`Close ${label}`}
        className={PANEL_BUTTON}
      >
        <X className="size-4" />
      </button>
    </header>
  );
}
