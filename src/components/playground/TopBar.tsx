"use client";

import { CheckCircle2, FilePlus, Loader2, RotateCcw, Save, Share2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
import { usePlayground } from "@/context/playground-context";
import { draftsAvailable } from "@/lib/drafts";
import { hasTheoryContent } from "@/lib/theory";
import { cn } from "@/lib/utils";
import { LanguageMenu } from "./LanguageMenu";
import { ThemeToggle } from "./ThemeToggle";
import { BrandBox, TopNav } from "./TopNav";

/** An icon button inside a rounded toolbar group. */
const CELL =
  "flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";
/** A rounded, bordered group of toolbar buttons. */
const GROUP =
  "flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-panel p-0.5 shadow-xs";

function TopBarButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={CELL}
    >
      {children}
    </button>
  );
}

function ResetButton() {
  const { state, actions } = usePlayground();
  const [open, setOpen] = useState(false);
  // Only an error from a Reset tried in this dialog is shown — not one left
  // over from an earlier action (e.g. a failed save).
  const [attempted, setAttempted] = useState(false);
  const isResetting = state.pendingAction === "reset";

  async function handleReset() {
    setAttempted(true);
    const ok = await actions.reset();
    if (ok) setOpen(false);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next) setAttempted(false);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger className={CELL} title="Reset" aria-label="Reset playground">
        <RotateCcw className="size-4" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset this playground?</AlertDialogTitle>
          <AlertDialogDescription>
            All files will be replaced with the starter template
            {state.playgroundId
              ? " and the shared link for this playground will stop working"
              : ""}
            . This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {attempted && state.actionError && (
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

/** Small confirmation for state.notice ("Saved", "Link copied…"). */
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
        <div className="flex items-center gap-2 rounded-4xl border border-border bg-popover px-3.5 py-1.5 text-xs font-medium text-popover-foreground shadow-lg">
          <CheckCircle2 className="size-3.5 text-success" />
          {state.notice}
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const { state, lang, actions, isReadOnly } = usePlayground();
  useActionErrorAlert();
  const isSaving = state.pendingAction === "save";
  const isSharing = state.pendingAction === "share";

  /** Leaving for Home drops unsaved edits — ask first if there are any. */
  function confirmLeave() {
    const edited =
      hasTheoryContent(state.theory) ||
      state.files.length !== lang.starter.length ||
      state.files.some(
        (f) => lang.starter.find((s) => s.path === f.path)?.content !== f.content,
      );
    // Edits stay as a local draft (lib/drafts) — only warn without one.
    return (
      !edited ||
      draftsAvailable() ||
      window.confirm(
        "Leave this project? This browser can't keep a draft, so unsaved changes will be lost.",
      )
    );
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
      <BrandBox />
      <TopNav beforeLeave={confirmLeave} />
      <span className="flex-1" />
      <LanguageMenu lang={lang} />

      <div className={GROUP}>
        {isReadOnly && (
          <button
            type="button"
            className={cn(CELL, "w-auto gap-1.5 px-2.5 text-xs font-medium")}
            onClick={() => {
              window.location.href = `${window.location.origin}${window.location.pathname}`;
            }}
          >
            <FilePlus className="size-4" />
            New
          </button>
        )}
        {!isReadOnly && (
          <TopBarButton
            label={state.playgroundId ? "Save" : "Run the code once before saving"}
            onClick={() => void actions.save()}
            disabled={!state.playgroundId || isSaving}
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
          </TopBarButton>
        )}
        <TopBarButton
          label={state.canShare ? "Share" : "Save first to get a shareable link"}
          onClick={() => void actions.share()}
          disabled={!state.canShare || isSharing}
        >
          {isSharing ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Share2 className="size-4" />
          )}
        </TopBarButton>
        {!isReadOnly && <ResetButton />}
      </div>
      <ThemeToggle />
      <NoticeToast />
    </header>
  );
}
