"use client";

import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import type { ComponentProps, ReactNode } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { PanelButton } from "@/components/playground/PanelButton";
import { cn } from "@/lib/utils";

const BUTTON =
  "h-6.5 rounded-md border px-2 text-xs leading-4 outline-none focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid pointer-coarse:h-9";

/** A question as VS Code asks it: a warning sign, Cancel and one blue button. */
export function AlertDialog({
  title,
  description,
  action,
  onAction,
  trigger,
  ...props
}: Omit<AlertDialogPrimitive.Root.Props, "children"> & {
  title: ReactNode;
  description: ReactNode;
  action: string;
  onAction: () => void;
  trigger?: ComponentProps<typeof AlertDialogPrimitive.Trigger>["render"];
}) {
  return (
    <AlertDialogPrimitive.Root {...props}>
      {trigger && <AlertDialogPrimitive.Trigger render={trigger} />}
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-scrim" />
        <AlertDialogPrimitive.Popup className="fixed inset-0 z-50 m-auto h-fit w-[min(450px,calc(100vw-2rem))] rounded-2xl border border-border bg-(--hover-widget) p-2 text-[13px] text-foreground shadow-(--widget-shadow) outline-none">
          <div className="flex gap-2 pt-3 pr-5 pl-1">
            <Codicon name="warning" className="text-2xl leading-none text-warning" />
            <div className="min-w-0 flex-1 pt-0.5">
              <AlertDialogPrimitive.Title className="leading-[18.2px] font-semibold break-words">
                {title}
              </AlertDialogPrimitive.Title>
              <AlertDialogPrimitive.Description className="mt-3 leading-5 dark:text-muted-foreground">
                {description}
              </AlertDialogPrimitive.Description>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialogPrimitive.Close
              className={cn(
                BUTTON,
                "border-foreground/15 bg-border hover:bg-input dark:bg-transparent dark:hover:bg-border",
              )}
            >
              Cancel
            </AlertDialogPrimitive.Close>
            <AlertDialogPrimitive.Close
              onClick={onAction}
              className={cn(
                BUTTON,
                "border-black/10 bg-primary text-primary-foreground hover:bg-(--primary-hover) focus-visible:bg-(--primary-hover) dark:border-white/10",
              )}
            >
              {action}
            </AlertDialogPrimitive.Close>
          </div>
          <AlertDialogPrimitive.Close
            render={<PanelButton icon="close" label="Close dialog" />}
            className="absolute top-2 right-2"
          />
        </AlertDialogPrimitive.Popup>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
