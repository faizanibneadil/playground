"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";

let lastKey = "";
if (typeof window !== "undefined")
  window.addEventListener(
    "keydown",
    (e) => {
      lastKey = e.key;
    },
    true,
  );

/** Opens on hover, or when Tab brings the focus: not when a dialog or a menu that
 * closes gives it back. */
function Tooltip({ onOpenChange, ...props }: TooltipPrimitive.Root.Props) {
  return (
    <TooltipPrimitive.Root
      onOpenChange={(open, details) => {
        if (open && details.reason === "trigger-focus" && lastKey !== "Tab")
          details.cancel();
        else onOpenChange?.(open, details);
      }}
      {...props}
    />
  );
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 3,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, "side" | "sideOffset">) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        className="isolate z-50"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "w-fit max-w-xs rounded-sm border border-foreground/20 bg-(--hover-widget) bg-clip-padding px-2 py-0.5 text-xs leading-[19px] text-foreground shadow-(--widget-shadow)",
            className,
          )}
          {...props}
        >
          {children}
          <TooltipPrimitive.Arrow className="size-1.5 rotate-45 border border-foreground/20 bg-(--hover-widget) bg-clip-padding data-[side=bottom]:-top-[4px] data-[side=bottom]:border-r-0 data-[side=bottom]:border-b-0 data-[side=left]:-right-[4px] data-[side=left]:border-b-0 data-[side=left]:border-l-0 data-[side=right]:-left-[4px] data-[side=right]:border-t-0 data-[side=right]:border-r-0 data-[side=top]:-bottom-[4px] data-[side=top]:border-t-0 data-[side=top]:border-l-0" />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipTrigger };
