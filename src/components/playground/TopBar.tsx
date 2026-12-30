"use client";

import {
  CheckCircle2,
  CircleAlert,
  FilePlus,
  Loader2,
  type LucideIcon,
  Play,
  Save,
  Share2,
  Square,
  X,
} from "lucide-react";
import { useState } from "react";
import { usePlayground } from "@/context/playground-context";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";
import { LanguagePicker } from "./LanguagePicker";
import { PanelSwitcher } from "./PanelSwitcher";
import { ProjectNameField } from "./ProjectNameField";
import { SettingsDialog } from "./SettingsDialog";
import { useWorkspace } from "./workspace";

function BarButton({
  label,
  icon: Icon,
  busy,
  onClick,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  busy?: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    // The title sits on a wrapper: a disabled button shows no tooltip, and it
    // is the disabled one that needs explaining.
    <span title={label}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        disabled={disabled || busy}
        className="flex size-8 shrink-0 items-center justify-center rounded-md pointer-coarse:size-9 text-muted-foreground outline-none transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
      </button>
    </span>
  );
}

function RunButton() {
  const { run, runner } = useWorkspace();
  const keys = usePlatform() === "mac" ? "⌘ Enter" : "Ctrl Enter";
  const running = runner?.running ?? false;
  return (
    <button
      type="button"
      onClick={running ? runner?.stop : run}
      title={running ? "Stop" : `Run (${keys})`}
      className={cn(
        "ml-1.5 flex h-8 w-18 shrink-0 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium pointer-coarse:h-9 outline-none transition-[filter] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        running
          ? "bg-destructive text-destructive-foreground"
          : "bg-run text-run-foreground",
      )}
    >
      {running ? (
        <Square className="size-3 fill-current" />
      ) : (
        <Play className="size-3 fill-current" />
      )}
      {running ? "Stop" : "Run"}
    </button>
  );
}

/** Confirmations ("Saved") pass by; an error stays until it is dismissed. */
function Toast() {
  const { state } = usePlayground();
  const [dismissed, setDismissed] = useState<string | null>(null);
  // Stays dismissed: every edit retries, and must not nag with the same error.
  const error = state.actionError !== dismissed ? state.actionError : null;
  const text = error ?? state.notice;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-[calc(var(--topbar)+0.75rem)] z-50 flex justify-center"
    >
      {text && (
        <div className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-lg bg-popover py-2 pr-2 pl-3.5 text-[13px] font-medium text-popover-foreground shadow-pop animate-in fade-in-0 slide-in-from-top-2">
          {error ? (
            <CircleAlert className="size-4 shrink-0 text-destructive" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0 text-success" />
          )}
          <span className="pr-1.5">{text}</span>
          {error && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setDismissed(error)}
              className="flex size-7 shrink-0 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const { state, actions, isReadOnly } = usePlayground();
  const { mode } = useWorkspace();
  const phone = mode === "pair";

  return (
    <header className="flex h-(--topbar) shrink-0 items-center gap-1 px-(--gutter)">
      <BrandMark className="mr-1 max-md:hidden" />
      <LanguagePicker />
      <div className={cn("min-w-0 flex-1", !phone && "max-md:invisible")}>
        <div className="max-w-60 max-[359px]:hidden">
          <ProjectNameField />
        </div>
      </div>
      {!phone && <PanelSwitcher />}
      <div className={cn("flex items-center justify-end", !phone && "md:flex-1")}>
        {isReadOnly ? (
          <BarButton
            label="New playground"
            icon={FilePlus}
            onClick={() => {
              window.location.href = window.location.pathname;
            }}
          />
        ) : (
          <BarButton
            label={state.playgroundId ? "Save" : "Run the code once before saving"}
            icon={Save}
            busy={state.pendingAction === "save"}
            disabled={!state.playgroundId}
            onClick={() => void actions.save()}
          />
        )}
        <BarButton
          label={state.canShare ? "Share" : "Save first to get a shareable link"}
          icon={Share2}
          busy={state.pendingAction === "share"}
          disabled={!state.canShare}
          onClick={() => void actions.share()}
        />
        <SettingsDialog />
        <RunButton />
      </div>
      <Toast />
    </header>
  );
}
