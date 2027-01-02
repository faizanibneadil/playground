"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Check,
  Columns2,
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
import { DOCK_IDS, type DockId, type PanelId } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { DOCK_LABELS, useDockTabs, useWorkspace } from "./workspace";

/** An icon button in a panel's header. */
export const PANEL_BUTTON =
  "flex size-6 shrink-0 items-center justify-center rounded-md text-foreground outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40 pointer-coarse:size-9";

/** A tab as in VS Code: full height, a line between tabs, and the open one in
 * the colour of what is under it with the accent line on top. */
export const TAB =
  "relative flex h-full items-center border-r border-border text-[13px] outline-none";
export const TAB_CLOSE =
  "mr-1.5 flex size-5 shrink-0 items-center justify-center rounded-md outline-none hover:bg-foreground/10 focus-visible:ring-1 focus-visible:ring-ring pointer-coarse:size-7";
export const TAB_ACTIVE =
  "bg-(--surface) text-foreground shadow-[inset_0_1px_0_var(--tab-active)]";
export const TAB_INACTIVE =
  "text-muted-foreground hover:bg-(--surface) hover:text-foreground";

/** VS Code's round counter. */
const BADGE =
  "flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-normal text-primary-foreground";

const DOCK_ICONS: Record<DockId, typeof PanelLeft> = {
  left: PanelLeft,
  main: Square,
  right: Columns2,
  bottom: PanelBottom,
  aux: PanelRight,
};

const MENU_ITEM =
  "flex h-6.5 cursor-default items-center gap-2.5 rounded-sm px-2 pointer-coarse:h-10 text-[13px] outline-none select-none data-highlighted:bg-selection";

/** Every panel's top row, as VS Code draws it where the panel is: a title in the
 * side bar, titles with a line under the open one in the bottom panel and the
 * secondary side bar, tabs in the editor groups. Drag a title to move the panel. */
export function PanelHeader({
  id,
  lead,
  children,
}: {
  id: PanelId;
  /** In place of the panel's own title (the editor's files). */
  lead?: ReactNode;
  /** The panel's own tools. */
  children?: ReactNode;
}) {
  const ws = useWorkspace();
  const tabs = useDockTabs(id);
  const { state } = usePlayground();
  const errors = state.logs.filter((l) => l.level === "error").length;
  const label = ws.panels.find((p) => p.id === id)?.label ?? id;
  const phone = ws.mode === "pair";
  const maximized = ws.maximized === id;
  const dock = ws.layout.dock[id];
  const grouped = phone || dock === "main" || dock === "right";
  const panelBar = !phone && (dock === "bottom" || dock === "aux");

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
    <header
      className={cn(
        "flex h-[35px] shrink-0 items-center gap-0.5 bg-background pr-2 pointer-coarse:h-11 pointer-coarse:pr-1",
        // The line under the tabs is a shadow, so the open tab can cover it.
        grouped ? "shadow-[inset_0_-1px_0_var(--border)]" : "pl-2",
      )}
    >
      <div className="flex h-full min-w-0 flex-1 items-center overflow-hidden">
        {tabs.map(({ id: tab, label: name, icon: Icon }) => {
          const active = tab === id;
          if (lead && active)
            return (
              <div
                key={tab}
                onPointerDown={(e) => startDrag(e, tab)}
                className={cn("flex h-full min-w-0", !phone && "touch-none")}
              >
                {lead}
              </div>
            );
          return (
            <div
              key={tab}
              className={cn(
                "flex h-full min-w-0 items-center",
                grouped && cn(TAB, active ? TAB_ACTIVE : TAB_INACTIVE),
              )}
            >
              <button
                type="button"
                aria-pressed={tabs.length > 1 ? active : undefined}
                title={phone ? name : `${name} (drag to move it)`}
                onPointerDown={(e) => startDrag(e, tab)}
                onClick={() => !active && ws.open(tab)}
                className={cn(
                  "flex h-full min-w-0 items-center gap-1.5 px-2.5 outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
                  !phone && "cursor-pointer touch-none",
                  !grouped && "text-[11px] uppercase",
                  !grouped && !active && "text-muted-foreground hover:text-foreground",
                )}
              >
                {grouped && <Icon className="size-4 shrink-0" />}
                <span
                  className={cn(
                    "truncate",
                    panelBar &&
                      active &&
                      "leading-[22px] shadow-[inset_0_-1px_0_var(--tab-active)]",
                    grouped && !active && "@max-[26rem]:hidden",
                  )}
                >
                  {name}
                </span>
                {tab === "console" && errors > 0 && (
                  <span
                    className={BADGE}
                    title={`${errors} ${errors === 1 ? "error" : "errors"}`}
                  >
                    {errors}
                  </span>
                )}
              </button>
              {grouped && !phone && active && (
                <button
                  type="button"
                  onClick={() => ws.close(tab)}
                  aria-label={`Close ${name}`}
                  title={`Close ${name}`}
                  className={TAB_CLOSE}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {children}
      {!phone && (
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Arrange ${label}`}
            title="Move, maximize or close"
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
                <Menu.Item className={MENU_ITEM} onClick={() => ws.close(id)}>
                  <X className="size-4 text-muted-foreground" />
                  Close {label}
                </Menu.Item>
                <div className="my-1 h-px bg-border" />
                {DOCK_IDS.map((to) => {
                  const Icon = DOCK_ICONS[to];
                  return (
                    <Menu.Item
                      key={to}
                      className={MENU_ITEM}
                      onClick={() => ws.move(id, to)}
                    >
                      <Icon className="size-4 text-muted-foreground" />
                      Move to {DOCK_LABELS[to].toLowerCase()}
                      {dock === to && (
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
      {(maximized || panelBar) && (
        <button
          type="button"
          onClick={() => ws.toggleMaximize(id)}
          aria-label={maximized ? "Restore size" : "Maximize"}
          title={maximized ? "Restore size" : "Maximize"}
          className={PANEL_BUTTON}
        >
          {maximized ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </button>
      )}
      {(phone || panelBar) && (
        <button
          type="button"
          onClick={() => (phone ? ws.close(id) : ws.toggleDock(dock))}
          aria-label={`Close ${phone ? label : DOCK_LABELS[dock].toLowerCase()}`}
          title={`Close ${phone ? label : DOCK_LABELS[dock].toLowerCase()}`}
          className={PANEL_BUTTON}
        >
          <X className="size-4" />
        </button>
      )}
    </header>
  );
}
