"use client";

import {
  BookOpen,
  Bot,
  CheckCircle2,
  FilePlus,
  FolderTree,
  LayoutGrid,
  Loader2,
  MonitorPlay,
  RotateCcw,
  Save,
  Share2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePlayground } from "@/context/playground-context";
import { iconForPath, LANGUAGES, type LanguageDef } from "@/lib/languages";
import { basename } from "@/lib/project-files";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";
import { type PanelId, useWorkspace } from "./workspace";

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

function LanguagePicker() {
  const { state, lang } = usePlayground();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function choose(target: LanguageDef) {
    setOpen(false);
    if (target.slug === lang.slug) return;
    const modified = state.files.some(
      (f) => lang.starter.find((s) => s.path === f.path)?.content !== f.content,
    );
    if (
      (modified || state.playgroundId) &&
      !window.confirm(
        `Switch to ${target.name}? This opens a new ${target.name} project.`,
      )
    ) {
      return;
    }
    router.push(target.slug === "html" ? "/" : `/${target.slug}/`);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        title={`Language: ${lang.name}`}
        aria-label={`Language: ${lang.name}. Change language`}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-panel text-foreground shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:bg-accent"
      >
        <LanguageIcon icon={lang.icon} monogram={lang.monogram} color={lang.color} />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-auto p-2">
        <div className="flex items-center gap-2 px-1 pb-2 text-[11px] font-medium text-muted-foreground">
          <LayoutGrid className="size-3.5" />
          Languages
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LANGUAGES.map((l) => {
            const active = l.slug === lang.slug;
            return (
              <button
                key={l.slug}
                type="button"
                aria-pressed={active}
                onClick={() => choose(l)}
                className={cn(
                  "flex w-28 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-center text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/50 bg-primary/10"
                    : "border-transparent hover:border-border hover:bg-accent",
                )}
              >
                <LanguageIcon
                  icon={l.icon}
                  monogram={l.monogram}
                  color={l.color}
                  className="size-6 text-[10px]"
                />
                <span
                  className={cn(
                    "w-full whitespace-nowrap text-[11px] leading-tight font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {l.name}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FileTabs() {
  const { state, actions } = usePlayground();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Keep the active tab in view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the active file changes.
  useEffect(() => {
    scrollRef.current
      ?.querySelector<HTMLElement>("[data-active='true']")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state.activePath]);

  return (
    <div
      ref={scrollRef}
      role="tablist"
      aria-label="Open files"
      className="flex h-9 min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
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
                ? "border-border bg-panel text-foreground shadow-xs"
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
        <div className="flex items-center gap-2 rounded-full border border-border bg-popover px-3.5 py-1.5 text-xs font-medium text-popover-foreground shadow-lg">
          <CheckCircle2 className="size-3.5 text-success" />
          {state.notice}
        </div>
      )}
    </div>
  );
}

const PANEL_TOGGLES: { id: PanelId; label: string; icon: typeof Bot }[] = [
  { id: "files", label: "Files", icon: FolderTree },
  { id: "output", label: "Preview / Output", icon: MonitorPlay },
  { id: "ai", label: "AI Chat", icon: Bot },
  { id: "theory", label: "Theory", icon: BookOpen },
];

/** Show/hide panels (a closed panel comes back from here). */
function PanelToggles() {
  const { isOpen, toggle } = useWorkspace();
  return (
    <fieldset className={cn(GROUP, "m-0 min-w-0")} aria-label="Panels">
      {PANEL_TOGGLES.map(({ id, label, icon: Icon }) => {
        const open = isOpen(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={open}
            title={open ? `Hide ${label}` : `Show ${label}`}
            aria-label={`${label} panel`}
            onClick={() => toggle(id)}
            className={cn(CELL, open && "bg-accent text-foreground")}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </fieldset>
  );
}

export function TopBar() {
  const { state, actions, isReadOnly } = usePlayground();
  useActionErrorAlert();
  const isSaving = state.pendingAction === "save";
  const isSharing = state.pendingAction === "share";

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
      <LanguagePicker />
      <div className="flex shrink-0 items-center gap-2 px-1">
        <span
          className="flex size-7 items-center justify-center rounded-lg font-mono text-[12px] font-bold text-white shadow-sm"
          style={{ backgroundImage: "var(--brand-gradient)" }}
          aria-hidden
        >
          {"{}"}
        </span>
        <span className="hidden text-[13px] font-semibold tracking-tight text-foreground sm:inline">
          Playground
        </span>
      </div>
      <span className="mx-1 hidden h-6 w-px shrink-0 bg-border sm:block" aria-hidden />

      <FileTabs />

      <PanelToggles />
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
