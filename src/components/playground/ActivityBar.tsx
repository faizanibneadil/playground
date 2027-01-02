"use client";

import { Settings } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SettingsDialog } from "./SettingsDialog";
import { useWorkspace } from "./workspace";

const ITEM =
  "relative flex size-12 shrink-0 items-center justify-center outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset";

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

/** The views of the side bar, then Settings. The open view's icon closes it. */
export function ActivityBar() {
  const { layout, panels, isVisible, open, close } = useWorkspace();
  return (
    <nav
      aria-label="Activity bar"
      className="flex w-12 shrink-0 flex-col border-r border-border bg-background"
    >
      {panels
        .filter(({ id }) => layout.dock[id] === "left")
        .map(({ id, label, icon: Icon }) => {
          const on = isVisible(id);
          return (
            <Hint key={id} label={label}>
              <TooltipTrigger
                aria-label={label}
                aria-pressed={on}
                onClick={() => (on ? close(id) : open(id))}
                className={cn(
                  ITEM,
                  on
                    ? "text-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-(--activity-active)"
                    : "text-muted-foreground",
                )}
              >
                <Icon className="size-6" strokeWidth={1.5} />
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
              <Settings className="size-6" strokeWidth={1.5} />
            </TooltipTrigger>
          }
        />
      </Hint>
    </nav>
  );
}
