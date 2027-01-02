import type { ComponentProps } from "react";
import { Codicon, type CodiconName } from "@/components/icons/Codicon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** An icon button as in VS Code's title bar and panel headers. */
export function PanelButton({
  icon,
  label,
  className,
  ...props
}: { icon: CodiconName; label: string } & ComponentProps<"button">) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            {...props}
            className={cn(
              "flex size-5.5 shrink-0 items-center justify-center rounded-md text-foreground outline-none hover:bg-(--toolbar-hover) focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40 pointer-coarse:size-9",
              className,
            )}
          />
        }
      >
        <Codicon name={icon} />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
