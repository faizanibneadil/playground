"use client";

import {
  Braces,
  CheckCircle2,
  FilePlus,
  Loader2,
  RotateCcw,
  Save,
  Share2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePlayground } from "@/context/playground-context";
import { cn } from "@/lib/utils";
import { ProjectNameField } from "./ProjectNameField";
import { ThemeToggle } from "./ThemeToggle";
import { ViewTabs } from "./ViewTabs";

function SaveButton() {
  const { state, actions } = usePlayground();
  const isSaving = state.pendingAction === "save";
  const disabled = !state.playgroundId || isSaving;

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={() => void actions.save()}
      disabled={disabled}
      title={
        state.playgroundId ? "Save this playground" : "Click Run in the preview first"
      }
      aria-label="Save this playground"
    >
      {isSaving ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Save className="size-3.5" />
      )}
    </Button>
  );
}

function ShareButton() {
  const { state, actions } = usePlayground();
  const isSharing = state.pendingAction === "share";

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={() => void actions.share()}
      disabled={isSharing}
      title="Share this playground"
      aria-label="Share this playground"
    >
      {isSharing ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Share2 className="size-3.5" />
      )}
    </Button>
  );
}

function ResetButton() {
  const { state, actions } = usePlayground();
  const [open, setOpen] = useState(false);
  const isResetting = state.pendingAction === "reset";

  async function handleReset() {
    const ok = await actions.reset();
    if (ok) setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        className={buttonVariants({ variant: "ghost", size: "icon" })}
        title="Reset playground"
        aria-label="Reset playground"
      >
        <RotateCcw className="size-3.5" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset this playground?</AlertDialogTitle>
          <AlertDialogDescription>
            Your HTML, CSS and JS will be replaced with the starter template
            {state.playgroundId
              ? " and the shared link for this playground will stop working"
              : ""}
            . This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {state.actionError && (
          <p className="text-xs text-destructive">{state.actionError}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={(e) => {
              e.preventDefault();
              void handleReset();
            }}
            disabled={isResetting}
          >
            {isResetting ? "Resetting…" : "Reset"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Shown only in read-only sessions — sends the viewer to a completely
 * fresh playground of their own. Uses a hard navigation so every bit of
 * local state resets, and the current origin so this works in dev too
 * (not just on the production domain). */
function NewPlaygroundButton() {
  return (
    <Button
      size="sm"
      variant="default"
      className="gap-1.5"
      onClick={() => {
        window.location.href = `${window.location.origin}${window.location.pathname}`;
      }}
    >
      <FilePlus className="size-3.5" />
      New Playground
    </Button>
  );
}

function useActionErrorAlert() {
  const { state } = usePlayground();
  const lastShown = useRef<string | null>(null);
  useEffect(() => {
    if (state.actionError && state.actionError !== lastShown.current) {
      lastShown.current = state.actionError;
      window.alert(state.actionError);
    }
  }, [state.actionError]);
}

/** Small floating confirmation for state.notice ("Saved", "Link copied…").
 * The context already clears the notice after 3s. */
function NoticeToast() {
  const { state } = usePlayground();
  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-x-0 top-14 z-50 flex justify-center transition-all duration-200",
        state.notice ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0",
      )}
    >
      {state.notice && (
        <div className="flex items-center gap-2 rounded-full border border-border bg-popover px-3.5 py-1.5 text-xs font-medium text-popover-foreground shadow-lg">
          <CheckCircle2 className="size-3.5 text-success" />
          {state.notice}
        </div>
      )}
    </div>
  );
}

function BrandMark() {
  return (
    <div className="flex shrink-0 items-center gap-2.5 pr-1">
      <span
        className="flex size-7 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5"
        style={{ backgroundImage: "var(--brand-gradient)" }}
        aria-hidden
      >
        <Braces className="size-3.5" strokeWidth={2.5} />
      </span>
      <span className="hidden text-[13px] font-semibold tracking-tight text-foreground lg:inline">
        Playground
      </span>
    </div>
  );
}

export function Header() {
  const { state, isReadOnly } = usePlayground();
  useActionErrorAlert();

  return (
    <header className="flex h-[52px] items-center justify-between gap-2 bg-background px-2 sm:px-3">
      {/* Theory/Practical switch. Desktop only — on mobile it moves into the
          bottom bar's Theory/Editor/Preview/Console tabs (see
          Playground.tsx's MobileView), so the header stays to just the
          project name and the right-side tools there. */}
      <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
        <BrandMark />
        <span className="hidden h-5 w-px bg-border lg:block" aria-hidden />
        <ViewTabs />
      </div>

      <div className="flex min-w-0 flex-1 items-center md:flex-none md:shrink-0 md:justify-center">
        <ProjectNameField />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 md:flex-1">
        {isReadOnly && <NewPlaygroundButton />}
        {(!isReadOnly || state.canShare) && (
          <div className="flex items-center gap-0.5 rounded-lg border border-border bg-panel p-0.5 shadow-xs">
            {!isReadOnly && <SaveButton />}
            {state.canShare && <ShareButton />}
            {!isReadOnly && <ResetButton />}
          </div>
        )}
        <ThemeToggle />
      </div>
      <NoticeToast />
    </header>
  );
}
