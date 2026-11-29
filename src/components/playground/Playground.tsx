"use client";

import { BookOpen, Code, Eye, type LucideIcon, Terminal } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { Group, Panel, useDefaultLayout } from "react-resizable-panels";
import { usePlayground } from "@/context/playground-context";
import { useIsMobile } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { ConsolePanel } from "./ConsolePanel";
import { EditorPanel } from "./EditorPanel";
import { Header } from "./Header";
import { PreviewPanel } from "./PreviewPanel";
import { ResizeHandle } from "./ResizeHandle";

// Tiptap (the rich-text editor, ProseMirror, StarterKit's node/mark set)
// only matters once someone opens the Theory tab, so it's loaded on
// demand rather than bundled into the initial JS for the Practical view.
const TheoryPanel = dynamic(
  () => import("./TheoryPanel").then((mod) => mod.TheoryPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Loading editor…
      </div>
    ),
  },
);

// The header is a fixed-height Panel (not user-resizable).
const HEADER_HEIGHT = 52;

/** Rounded, bordered surface every desktop pane floats in. The gaps
 * between cards double as the (invisible) resize targets. */
function PanelCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "h-full overflow-hidden rounded-xl border border-border bg-panel shadow-panel",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** localStorage, guarded — it can throw in private mode / blocked storage. */
const layoutStorage = {
  getItem(key: string) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore — the layout still works, it just isn't remembered.
    }
  },
};

export function Playground() {
  const { state } = usePlayground();
  const isMobile = useIsMobile();

  return (
    <Group orientation="vertical" className="h-dvh bg-background">
      <Panel
        id="header"
        defaultSize={HEADER_HEIGHT}
        minSize={HEADER_HEIGHT}
        maxSize={HEADER_HEIGHT}
        groupResizeBehavior="preserve-pixel-size"
      >
        <Header />
      </Panel>

      <Panel id="main-content" minSize={120}>
        {isMobile ? (
          <MobileView />
        ) : (
          <div className="h-full px-2 pb-2">
            {state.mainView === "theory" ? (
              <PanelCard>
                <TheoryPanel />
              </PanelCard>
            ) : (
              <DesktopPracticalView />
            )}
          </div>
        )}
      </Panel>
    </Group>
  );
}

const noopSubscribe = () => () => {};

/** false while hydrating server-rendered HTML, true on every client render. */
function useIsHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function DesktopPracticalView() {
  // Remembers the user's panel sizes between visits. Saved sizes only exist
  // in the browser, so the panels are never server-rendered (that would
  // hydrate with the default sizes and mismatch). A pure client render —
  // e.g. the static export — mounts them straight away.
  const isHydrated = useIsHydrated();
  const columns = useDefaultLayout({
    id: "playground:layout:columns",
    storage: layoutStorage,
  });
  const rows = useDefaultLayout({ id: "playground:layout:rows", storage: layoutStorage });

  if (!isHydrated) return null;

  return (
    <Group
      orientation="horizontal"
      className="h-full"
      defaultLayout={columns.defaultLayout}
      onLayoutChanged={columns.onLayoutChanged}
    >
      <Panel id="editor" defaultSize="50%" minSize="20%">
        <PanelCard>
          <EditorPanel />
        </PanelCard>
      </Panel>
      <ResizeHandle direction="horizontal" />
      <Panel id="preview-console-column" defaultSize="50%" minSize="20%">
        <Group
          orientation="vertical"
          className="h-full"
          defaultLayout={rows.defaultLayout}
          onLayoutChanged={rows.onLayoutChanged}
        >
          <Panel id="preview" defaultSize="68%" minSize="15%">
            <PanelCard>
              <PreviewPanel />
            </PanelCard>
          </Panel>
          <ResizeHandle direction="vertical" />
          <Panel id="console" defaultSize="32%" minSize="10%">
            <PanelCard>
              <ConsolePanel />
            </PanelCard>
          </Panel>
        </Group>
      </Panel>
    </Group>
  );
}

type PracticalPane = "editor" | "preview" | "console";
type MobilePane = "theory" | PracticalPane;

const MOBILE_PANES: { id: MobilePane; label: string; icon: LucideIcon }[] = [
  { id: "theory", label: "Theory", icon: BookOpen },
  { id: "editor", label: "Editor", icon: Code },
  { id: "preview", label: "Preview", icon: Eye },
  { id: "console", label: "Console", icon: Terminal },
];

/** Keeps a pane mounted (hidden ones are display:none) so the preview
 * iframe keeps running and console logs keep arriving while the student
 * is looking at a different pane. */
function PaneSlot({ active, children }: { active: boolean; children: ReactNode }) {
  return <div className={cn("absolute inset-0", !active && "hidden")}>{children}</div>;
}

/** Mobile layout: Theory, Editor, Preview and Console all live as tabs in
 * one bottom bar (the header only keeps the project name + right-side
 * tools — see Header.tsx). Theory shares `state.mainView` with the
 * desktop header tabs, so switching device width mid-session lands on
 * the same view; Editor/Preview/Console are a separate, mobile-only
 * sub-selection kept in local state. */
function MobileView() {
  const { state, actions } = usePlayground();
  const [practicalPane, setPracticalPane] = useState<PracticalPane>("editor");

  const isTheory = state.mainView === "theory";
  const activePane: MobilePane = isTheory ? "theory" : practicalPane;

  function selectPane(pane: MobilePane) {
    if (pane === "theory") {
      actions.setMainView("theory");
      return;
    }
    actions.setMainView("practical");
    setPracticalPane(pane);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="relative mx-2 min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-panel shadow-panel">
        {isTheory ? (
          <TheoryPanel />
        ) : (
          <>
            <PaneSlot active={activePane === "editor"}>
              <EditorPanel />
            </PaneSlot>
            <PaneSlot active={activePane === "preview"}>
              <PreviewPanel />
            </PaneSlot>
            <PaneSlot active={activePane === "console"}>
              <ConsolePanel />
            </PaneSlot>
          </>
        )}
      </div>
      <nav
        aria-label="Playground view"
        className="m-2 grid h-14 shrink-0 grid-cols-4 gap-1 rounded-xl border border-border bg-panel p-1 shadow-panel"
      >
        {MOBILE_PANES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={activePane === id}
            onClick={() => selectPane(id)}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground",
              activePane === id && "bg-accent text-foreground shadow-sm",
            )}
          >
            <Icon className={cn("size-4", activePane === id && "text-primary")} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
