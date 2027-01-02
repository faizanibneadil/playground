"use client";

import { Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SettingsDialog } from "./SettingsDialog";
import { useWorkspace } from "./workspace";

const ITEM =
  "group flex size-9 shrink-0 items-center justify-center rounded-md outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset";
const FILL = "flex size-8 items-center justify-center rounded-md";

function Hint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      {children}
      <TooltipContent side="right" className="text-[13px] font-normal">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Explorer and Theory wherever they are, whatever else is in the side bar, then
 * Settings. The open view's icon closes it. */
export function ActivityBar() {
  const { layout, panels, isVisible, isDockOpen, open, close } = useWorkspace();
  return (
    <nav
      aria-label="Activity bar"
      className={cn(
        "flex w-11 shrink-0 flex-col items-center gap-2 overflow-y-auto rounded-2xl border border-(--card-edge) py-1 [scrollbar-width:none]",
        // One card with the side bar.
        isDockOpen("left") ? "rounded-r-none" : "mr-1",
      )}
    >
      {panels
        .filter(
          ({ id }) => id === "files" || id === "theory" || layout.dock[id] === "left",
        )
        .map(({ id, label, icon: Icon }) => {
          const on = isVisible(id);
          return (
            <Hint key={id} label={label}>
              <TooltipTrigger
                aria-label={label}
                aria-pressed={on}
                onClick={() => (on ? close(id) : open(id))}
                className={cn(ITEM, on ? "text-foreground" : "text-muted-foreground")}
              >
                <span
                  className={cn(FILL, on ? "bg-accent" : "group-hover:bg-foreground/5")}
                >
                  <Icon className="size-6" strokeWidth={1.5} />
                </span>
              </TooltipTrigger>
            </Hint>
          );
        })}
      <Hint label="Settings">
        <SettingsDialog
          trigger={
            <TooltipTrigger
              aria-label="Settings"
              className={cn(ITEM, "mt-auto text-muted-foreground")}
            >
              <span className={cn(FILL, "group-hover:bg-foreground/5")}>
                <Settings className="size-6" strokeWidth={1.5} />
              </span>
            </TooltipTrigger>
          }
        />
      </Hint>
    </nav>
  );
}
