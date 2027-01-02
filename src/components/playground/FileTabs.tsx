"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";
import { TAB, TAB_ACTIVE, TAB_CLOSE, TAB_INACTIVE } from "./PanelHeader";

/** Open-file tabs, shown in the Editor panel header. Like browser tabs, they
 * shrink to their icons instead of scrolling. */
export function FileTabs() {
  const { state, actions } = usePlayground();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Keep the active tab in view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the active file changes.
  useEffect(() => {
    // Scroll only the tab strip — scrollIntoView would also slide the
    // whole workspace sideways.
    const strip = scrollRef.current;
    const tab = strip?.querySelector<HTMLElement>("[data-active='true']");
    if (!strip || !tab) return;
    const left = tab.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = left + tab.offsetWidth - strip.clientWidth;
  }, [state.activePath]);

  return (
    <div
      ref={scrollRef}
      role="tablist"
      aria-label="Open files"
      className="flex h-full min-w-0 flex-1 items-center overflow-hidden"
    >
      {state.openTabs.map((path) => {
        const isActive = path === state.activePath;
        const icon = iconForPath(path);
        return (
          <div
            key={path}
            data-active={isActive}
            className={cn(
              TAB,
              "group overflow-hidden",
              isActive
                ? cn(TAB_ACTIVE, "min-w-24 shrink-[0.2]")
                : cn(TAB_INACTIVE, "min-w-9"),
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              title={path}
              onClick={() => actions.openFile(path)}
              onAuxClick={(e) => {
                if (e.button === 1) actions.closeTab(path);
              }}
              className="flex h-full min-w-0 items-center gap-1.5 px-2.5 outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <LanguageIcon {...icon} className="size-4 text-[8px]" />
              <span
                className={cn("min-w-0 truncate", !isActive && "@max-[26rem]:hidden")}
              >
                {basename(path)}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Close ${basename(path)}`}
              onClick={() => actions.closeTab(path)}
              className={cn(
                TAB_CLOSE,
                // Keeps its place, as in VS Code, so a tab never changes width.
                !isActive &&
                  "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 @max-[26rem]:hidden pointer-coarse:hidden",
              )}
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
