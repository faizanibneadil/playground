"use client";

import { Menu } from "@base-ui/react/menu";
import { type ReactNode, useEffect, useRef } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { usePlayground } from "@/context/playground-context";
import { DOCK_IDS, type PanelId } from "@/lib/layout";
import { cn } from "@/lib/utils";
import {
  FileTabs,
  TAB,
  TAB_ACTIVE,
  TAB_BUTTON,
  TAB_INACTIVE,
  TAB_INACTIVE_FILE,
  tabClose,
} from "./FileTabs";
import { MENU_ITEM, MENU_POPUP, MENU_SEPARATOR } from "./menu";
import { PanelButton } from "./PanelButton";
import { DOCK_LABELS, useDockTabs, useWorkspace } from "./workspace";

/** VS Code's round counter. */
const BADGE =
  "flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-normal text-primary-foreground";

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
        "flex h-8 shrink-0 items-center gap-1 pr-1 pointer-coarse:h-11",
        dock === "left"
          ? "pl-[13px]"
          : "bg-border shadow-[inset_0_-1px_var(--card-edge)]",
      )}
    >
      <div
        ref={strip}
        onWheel={(e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        }}
        className="flex h-full min-w-0 flex-1 items-center overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
      >
        {tabs.map(({ id: tab, label: name }) => {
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
                  : cn(
                      TAB,
                      active ? TAB_ACTIVE : TAB_INACTIVE,
                      !active &&
                        (inEditors
                          ? TAB_INACTIVE_FILE
                          : "dark:text-muted-foreground dark:hover:text-foreground"),
                    ),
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
                  inEditors && "pl-3",
                  "cursor-pointer select-none",
                  !inEditors && "touch-none",
                )}
              >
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
                  <Codicon name="close" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {children}
      <Menu.Root>
        <Menu.Trigger
          render={<PanelButton icon="ellipsis" label={`Arrange ${label}`} />}
        />
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={4} className="z-50 outline-none">
            <Menu.Popup className={MENU_POPUP}>
              <Menu.Item className={MENU_ITEM} onClick={() => ws.toggleMaximize(id)}>
                {maximized ? "Restore size" : "Fill the workspace"}
              </Menu.Item>
              <Menu.Item className={MENU_ITEM} onClick={() => ws.close(id)}>
                Close {label}
              </Menu.Item>
              <div className={MENU_SEPARATOR} />
              {DOCK_IDS.map((to) => (
                <Menu.Item key={to} className={MENU_ITEM} onClick={() => ws.move(id, to)}>
                  {dock === to && (
                    <>
                      <Codicon name="check" className="absolute left-[5px]" />
                      <span className="sr-only">Current place:</span>
                    </>
                  )}
                  Move to {DOCK_LABELS[to].toLowerCase()}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {(maximized || panelBar) && (
        <span aria-hidden className="ml-1 h-4 w-px shrink-0 bg-foreground/50" />
      )}
      {(maximized || panelBar) && (
        <PanelButton
          icon={maximized ? "screen-normal" : "screen-full"}
          label={maximized ? "Restore size" : "Maximize"}
          onClick={() => ws.toggleMaximize(id)}
          // Without room for it and the title, it is still in the menu.
          className={cn(!maximized && "@max-[12rem]:hidden")}
        />
      )}
      {panelBar && (
        <PanelButton
          icon="close"
          label={`Close ${DOCK_LABELS[dock].toLowerCase()}`}
          onClick={() => ws.toggleDock(dock)}
        />
      )}
    </header>
  );
}
