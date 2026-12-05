"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";

/** Open-file tabs, shown in the Editor panel header. */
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

  // When the tabs don't fit: arrows at the cut-off side(s), a fade at the
  // edge, and the mouse wheel scrolls the strip sideways.
  const [overflow, setOverflow] = useState({ left: false, right: false });
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when tabs change.
  useEffect(() => {
    const strip = scrollRef.current;
    if (!strip) return;
    const measure = () => {
      const left = strip.scrollLeft > 1;
      const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
      setOverflow((o) => (o.left === left && o.right === right ? o : { left, right }));
    };
    const onWheel = (e: WheelEvent) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey || strip.scrollWidth <= strip.clientWidth)
        return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      strip.scrollLeft += e.deltaY;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    strip.addEventListener("scroll", measure, { passive: true });
    strip.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      strip.removeEventListener("scroll", measure);
      strip.removeEventListener("wheel", onWheel);
    };
  }, [state.openTabs]);
  const scrollBy = (dx: number) =>
    scrollRef.current?.scrollBy({ left: dx, behavior: "smooth" });
  const ARROW =
    "flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex h-full min-w-0 flex-1 items-center">
      {overflow.left && (
        <button
          type="button"
          aria-label="Scroll tabs left"
          onClick={() => scrollBy(-160)}
          className={cn(ARROW, "ml-1")}
        >
          <ChevronLeft className="size-3.5" />
        </button>
      )}
      <div
        ref={scrollRef}
        role="tablist"
        aria-label="Open files"
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto pl-1.5 [scrollbar-width:none]",
          overflow.right &&
            "[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]",
        )}
      >
        {state.openTabs.map((path) => {
          const isActive = path === state.activePath;
          const icon = iconForPath(path);
          return (
            <div
              key={path}
              data-active={isActive}
              className={cn(
                "group relative flex h-8 shrink-0 items-center rounded-lg border text-xs transition-colors",
                isActive
                  ? "border-border bg-editor text-foreground shadow-xs"
                  : "border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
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
                className="flex h-full items-center gap-2 pr-1 pl-3 outline-none"
              >
                <LanguageIcon {...icon} className="size-3.5 text-[8px]" />
                <span className="max-w-40 truncate">{basename(path)}</span>
              </button>
              <button
                type="button"
                aria-label={`Close ${basename(path)}`}
                onClick={() => actions.closeTab(path)}
                className={cn(
                  "mr-1 flex size-5 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:opacity-100",
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                )}
              >
                <X className="size-3" />
              </button>
            </div>
          );
        })}
      </div>
      {overflow.right && (
        <button
          type="button"
          aria-label="Scroll tabs right"
          onClick={() => scrollBy(160)}
          className={cn(ARROW, "mr-0.5")}
        >
          <ChevronRight className="size-3.5" />
        </button>
      )}
    </div>
  );
}
