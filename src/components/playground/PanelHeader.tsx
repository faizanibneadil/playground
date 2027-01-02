"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Check,
  Columns2,
  Ellipsis,
  Maximize,
  Minimize,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Square,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { usePlayground } from "@/context/playground-context";
import { DOCK_IDS, type DockId, type PanelId } from "@/lib/layout";
import { cn } from "@/lib/utils";
import {
  FileTabs,
  TAB,
  TAB_ACTIVE,
  TAB_BUTTON,
  TAB_INACTIVE,
  tabClose,
} from "./FileTabs";
import { DOCK_LABELS, useDockTabs, useWorkspace } from "./workspace";

/** An icon button in a panel's header. */
export const PANEL_BUTTON =
  "flex size-6 shrink-0 items-center justify-center rounded-md text-foreground outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40 pointer-coarse:size-9";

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
  "flex h-6.5 cursor-default items-center gap-2.5 rounded-sm px-2 pointer-coarse:h-10 text-[13px] outline-none select-none data-highlighted:bg-selection data-highlighted:text-primary-foreground";

/** Every panel's top row, as VS Code draws it where the panel is: a title in the
 * side bar, a strip of tabs anywhere else. In the editor's place its files are tabs
 * like the panels beside it. Drag a title to move the panel. */
export function PanelHeader({
  id,
  children,
}: {
  id: PanelId;
  /** The panel's own tools. */
  children?: ReactNode;
}) {
  const ws = useWorkspace();
  const tabs = useDockTabs(id);
  const { state } = usePlayground();
  const errors = state.logs.filter((l) => l.level === "error").length;
  const label = ws.panels.find((p) => p.id === id)?.label ?? id;
  const maximized = ws.maximized === id;
  const dock = ws.layout.dock[id];
  const inEditors = dock === "main" || dock === "right";
  const panelBar = dock === "bottom" || dock === "aux";
  const filesAreTabs = state.openTabs.length > 0;

  // The open tab stays in view: when another opens, and when the strip shows or
  // changes its width. Not scrollIntoView, which would also slide the workspace.
  const strip = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another file is another open tab.
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const tab = el.querySelector("[data-active=true]")?.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      if (!tab) return;
      if (tab.right > box.right) el.scrollLeft += tab.right - box.right;
      if (tab.left < box.left) el.scrollLeft += tab.left - box.left;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [state.activePath, state.openTabs.length]);

  /** A press that moves is a drag; a press that doesn't selects the tab. */
  function startDrag(e: React.PointerEvent, panel: PanelId) {
    // A finger scrolls the editor's tabs; the menu moves them.
    if (e.button !== 0 || (inEditors && e.pointerType === "touch")) return;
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
        "flex h-8 shrink-0 items-center gap-0.5 pr-1 pointer-coarse:h-11",
        dock === "left" ? "pl-3" : "bg-border",
      )}
    >
      <div
        ref={strip}
        onWheel={(e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        }}
        className="flex h-full min-w-0 flex-1 items-center overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
      >
        {tabs.map(({ id: tab, label: name, icon: Icon }) => {
          const active = tab === id;
          if (tab === "editor" && filesAreTabs)
            return (
              <FileTabs
                key={tab}
                front={active}
                onPointerDown={(e) => startDrag(e, tab)}
              />
            );
          // Nothing to switch to: a title, which only drags.
          const Title = tabs.length > 1 ? "button" : "span";
          return (
            <div
              key={tab}
              data-active={active}
              className={cn(
                dock === "left"
                  ? "min-w-0 text-xs font-semibold"
                  : cn(TAB, active ? TAB_ACTIVE : TAB_INACTIVE),
              )}
            >
              <Title
                {...(tabs.length > 1 && { type: "button", "aria-pressed": active })}
                title={`${name} (drag to move it)`}
                onPointerDown={(e) => startDrag(e, tab)}
                onClick={() => !active && ws.open(tab)}
                className={cn(
                  dock === "left" ? "block truncate" : TAB_BUTTON,
                  panelBar && "px-4",
                  "cursor-pointer select-none",
                  !inEditors && "touch-none",
                )}
              >
                {inEditors && <Icon className="size-4 shrink-0" />}
                <span className="truncate">{name}</span>
                {tab === "console" && errors > 0 && (
                  <span
                    className={BADGE}
                    title={`${errors} ${errors === 1 ? "error" : "errors"}`}
                  >
                    {errors}
                  </span>
                )}
              </Title>
              {inEditors && (
                <button
                  type="button"
                  onClick={() => ws.close(tab)}
                  aria-label={`Close ${name}`}
                  title={`Close ${name}`}
                  className={tabClose(active)}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {children}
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
                  <Minimize className="size-4" />
                ) : (
                  <Maximize className="size-4" />
                )}
                {maximized ? "Restore size" : "Fill the workspace"}
              </Menu.Item>
              <Menu.Item className={MENU_ITEM} onClick={() => ws.close(id)}>
                <X className="size-4" />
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
                    <Icon className="size-4" />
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
      {(maximized || panelBar) && (
        <button
          type="button"
          onClick={() => ws.toggleMaximize(id)}
          aria-label={maximized ? "Restore size" : "Maximize"}
          title={maximized ? "Restore size" : "Maximize"}
          // Without room for it and the title, it is still in the menu.
          className={cn(PANEL_BUTTON, !maximized && "@max-[12rem]:hidden")}
        >
          {maximized ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </button>
      )}
      {panelBar && (
        <button
          type="button"
          onClick={() => ws.toggleDock(dock)}
          aria-label={`Close ${DOCK_LABELS[dock].toLowerCase()}`}
          title={`Close ${DOCK_LABELS[dock].toLowerCase()}`}
          className={PANEL_BUTTON}
        >
          <X className="size-4" />
        </button>
      )}
    </header>
  );
}
