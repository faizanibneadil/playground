"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";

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
      className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-hidden"
    >
      {state.openTabs.map((path) => {
        const isActive = path === state.activePath;
        const icon = iconForPath(path);
        return (
          <div
            key={path}
            data-active={isActive}
            className={cn(
              "group relative flex h-7 items-center overflow-hidden rounded-sm pointer-coarse:h-9 pointer-coarse:rounded-md text-[13px] transition-colors",
              isActive
                ? "min-w-24 shrink-[0.2] bg-accent font-medium text-foreground"
                : "min-w-7 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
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
              className="flex h-full min-w-0 items-center gap-1.5 px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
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
                "mr-1 flex size-5 shrink-0 items-center justify-center rounded-sm pointer-coarse:size-7 text-muted-foreground outline-none hover:bg-foreground/8 hover:text-foreground",
                !isActive && "hidden group-hover:flex pointer-coarse:hidden",
              )}
            >
              <X className="size-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
