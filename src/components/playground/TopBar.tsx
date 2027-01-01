"use client";

import {
  CircleX,
  FilePlus,
  Info,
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
        className="flex size-7 shrink-0 items-center justify-center rounded-md pointer-coarse:size-9 text-muted-foreground outline-none transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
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
        "ml-1.5 flex h-6.5 w-16 shrink-0 items-center justify-center gap-1.5 rounded-md text-[13px] pointer-coarse:h-9 outline-none transition-[filter] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        running
          ? "bg-destructive text-destructive-foreground"
          : "bg-primary text-primary-foreground",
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

/** Notifications as VS Code draws them, in the bottom left corner.
 * Confirmations ("Saved") pass by; an error stays until it is dismissed. */
function Toast() {
  const { state } = usePlayground();
  const { mode } = useWorkspace();
  const [dismissed, setDismissed] = useState<string | null>(null);
  // Stays dismissed: every edit retries, and must not nag with the same error.
  const error = state.actionError !== dismissed ? state.actionError : null;
  const text = error ?? state.notice;
  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed left-2 z-50 w-[min(450px,calc(100vw-1rem))]",
        // Phones have the panel switches along the bottom.
        mode === "pair"
          ? "bottom-[calc(3.75rem+env(safe-area-inset-bottom))]"
          : "bottom-2",
      )}
    >
      {text && (
        <div className="pointer-events-auto flex min-h-[42px] items-start gap-2.5 rounded-md bg-popover py-2.5 pr-1.5 pl-2.5 text-[13px] leading-[22px] text-popover-foreground shadow-pop animate-in fade-in-0 slide-in-from-bottom-2">
          {error ? (
            <CircleX className="mt-[3px] size-4 shrink-0 text-destructive" />
          ) : (
            <Info className="mt-[3px] size-4 shrink-0 text-link" />
          )}
          <span className="min-w-0 flex-1 break-words">{text}</span>
          {error && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setDismissed(error)}
              className="flex size-5.5 shrink-0 items-center justify-center rounded-md outline-none pointer-coarse:-my-2 pointer-coarse:size-9 hover:bg-foreground/10 focus-visible:ring-1 focus-visible:ring-ring"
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

  return (
    // The name is centred on the screen, or in what is left where that is less.
    <header className="grid h-(--topbar) shrink-0 grid-cols-[1fr_minmax(0,15rem)_1fr] items-center gap-1 px-2">
      <div className="flex items-center gap-1">
        <BrandMark className="mr-1 max-md:hidden" />
        <LanguagePicker />
      </div>
      <div className="min-w-0">
        <div className="max-[359px]:hidden">
          <ProjectNameField className="justify-center px-2 text-center md:px-7" />
        </div>
      </div>
      <div className="flex items-center justify-end">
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
