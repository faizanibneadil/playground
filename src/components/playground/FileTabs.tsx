"use client";

import type { PointerEventHandler } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { usePlayground } from "@/context/playground-context";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";

/** A tab as in VS Code. It never shrinks: the strip (PanelHeader) scrolls. The
 * open one has the colour of what is under it. */
export const TAB = "group relative flex max-w-full shrink-0 items-center text-[13px]";
export const TAB_ACTIVE = "tab-open h-full text-foreground";
/** Leaves the line under the strip free. */
export const TAB_INACTIVE = "mb-px h-[calc(100%-1px)] rounded-md hover:text-foreground";
export const TAB_INACTIVE_FILE = "text-muted-foreground hover:bg-(--tab-hover)";
export const TAB_BUTTON =
  "flex h-full min-w-0 items-center gap-1.5 outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset";
/** Keeps its place while hidden, so a tab never changes width. */
export const tabClose = (active: boolean) =>
  cn(
    "mr-1.5 ml-1 flex size-5 shrink-0 items-center justify-center rounded-md outline-none hover:bg-(--toolbar-hover) focus-visible:ring-1 focus-visible:ring-ring pointer-coarse:size-7",
    !active &&
      "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:invisible",
  );

/** The open files. `front`: the editor is what shows under them. */
export function FileTabs({
  front,
  onPointerDown,
}: {
  front: boolean;
  onPointerDown: PointerEventHandler;
}) {
  const { state, actions } = usePlayground();
  return (
    <div
      role="tablist"
      aria-label="Open files"
      className="contents"
      onPointerDown={onPointerDown}
    >
      {state.openTabs.map((path) => {
        const active = front && path === state.activePath;
        return (
          <div
            key={path}
            data-active={active}
            className={cn(TAB, active ? TAB_ACTIVE : cn(TAB_INACTIVE, TAB_INACTIVE_FILE))}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              aria-keyshortcuts="Delete"
              title={path}
              onClick={() => actions.openFile(path)}
              onAuxClick={(e) => {
                if (e.button === 1) actions.closeTab(path);
              }}
              onKeyDown={(e) => {
                if (e.key === "Delete") actions.closeTab(path);
              }}
              className={cn(TAB_BUTTON, "pl-3")}
            >
              <span className="truncate">{basename(path)}</span>
            </button>
            {/* A tab list may only hold tabs; the keyboard has Delete. */}
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              title={`Close ${basename(path)}`}
              onClick={() => actions.closeTab(path)}
              className={tabClose(active)}
            >
              <Codicon name="close" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
