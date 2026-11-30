"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Horizontal workspace of panel cards.
 *
 * Every panel has its own width in pixels. Dragging a handle resizes only the
 * panel on its left — the panels to the right just move over — so making a
 * panel bigger grows the workspace and it scrolls horizontally instead of
 * squeezing its neighbours. The editor (the `fill` panel) also stretches to
 * use any spare width. Panels can be closed (X) and reopened from the top
 * bar; widths and visibility are remembered in localStorage.
 */

export type PanelId = "files" | "editor" | "output" | "ai" | "theory";

export interface PanelSpec {
  id: PanelId;
  label: string;
  defaultWidth: number;
  minWidth: number;
  /** Stretches to fill free space (the editor). */
  fill?: boolean;
  /** Can't be closed. */
  pinned?: boolean;
}

export const PANELS: PanelSpec[] = [
  { id: "files", label: "Files", defaultWidth: 220, minWidth: 170 },
  {
    id: "editor",
    label: "Editor",
    defaultWidth: 400,
    minWidth: 320,
    fill: true,
    pinned: true,
  },
  { id: "output", label: "Preview / Output", defaultWidth: 430, minWidth: 260 },
  { id: "ai", label: "AI Chat", defaultWidth: 320, minWidth: 260 },
  { id: "theory", label: "Theory", defaultWidth: 400, minWidth: 260 },
];

const STORAGE_KEY = "playground:workspace:v3";
const DEFAULT_HIDDEN: PanelId[] = ["theory"];
const KEYBOARD_STEP = 24;

interface StoredLayout {
  widths: Partial<Record<PanelId, number>>;
  hidden: PanelId[];
}

function readStored(): StoredLayout | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLayout;
    if (typeof parsed !== "object" || !parsed || !Array.isArray(parsed.hidden))
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStored(layout: StoredLayout) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore — the layout still works, it just isn't remembered.
  }
}

interface WorkspaceContextValue {
  isOpen: (id: PanelId) => boolean;
  open: (id: PanelId) => void;
  close: (id: PanelId) => void;
  toggle: (id: PanelId) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within a WorkspaceProvider");
  return ctx;
}

const defaultWidths = () =>
  Object.fromEntries(PANELS.map((p) => [p.id, p.defaultWidth])) as Record<
    PanelId,
    number
  >;

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [widths, setWidths] = useState<Record<PanelId, number>>(defaultWidths);
  const [hidden, setHidden] = useState<Set<PanelId>>(() => new Set(DEFAULT_HIDDEN));
  // Saving starts only once the stored layout has been applied, so the
  // defaults never overwrite it.
  const [restored, setRestored] = useState(false);

  // Restore after mount (localStorage doesn't exist during prerendering).
  useEffect(() => {
    const stored = readStored();
    if (stored) {
      setWidths((w) => ({ ...w, ...stored.widths }));
      setHidden(
        new Set(stored.hidden.filter((id) => !PANELS.find((p) => p.id === id)?.pinned)),
      );
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) writeStored({ widths, hidden: [...hidden] });
  }, [widths, hidden, restored]);

  const setOpen = (id: PanelId, open: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (open) next.delete(id);
      else if (!PANELS.find((p) => p.id === id)?.pinned) next.add(id);
      return next;
    });

  const value: WorkspaceContextValue = {
    isOpen: (id) => !hidden.has(id),
    open: (id) => setOpen(id, true),
    close: (id) => setOpen(id, false),
    toggle: (id) => setOpen(id, hidden.has(id)),
  };

  return (
    <WorkspaceContext value={value}>
      <WorkspaceLayoutContext value={{ widths, setWidths, hidden }}>
        {children}
      </WorkspaceLayoutContext>
    </WorkspaceContext>
  );
}

const WorkspaceLayoutContext = createContext<{
  widths: Record<PanelId, number>;
  setWidths: React.Dispatch<React.SetStateAction<Record<PanelId, number>>>;
  hidden: Set<PanelId>;
} | null>(null);

function ResizeHandle({
  spec,
  panelRef,
  onResize,
  onReset,
}: {
  spec: PanelSpec;
  panelRef: React.RefObject<HTMLDivElement | null>;
  onResize: (width: number) => void;
  onReset: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> can't be focused/dragged; this is the ARIA window-splitter pattern.
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${spec.label}`}
      aria-valuemin={spec.minWidth}
      aria-valuenow={Math.round(panelRef.current?.offsetWidth ?? spec.defaultWidth)}
      tabIndex={0}
      data-dragging={dragging}
      className="resize-handle w-1.5 shrink-0 cursor-col-resize touch-none"
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const current = panelRef.current?.offsetWidth ?? spec.defaultWidth;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          onResize(current + (e.key === "ArrowRight" ? KEYBOARD_STEP : -KEYBOARD_STEP));
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const startX = e.clientX;
        const startWidth = panelRef.current?.offsetWidth ?? spec.defaultWidth;
        setDragging(true);
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        // Iframes would swallow pointer events mid-drag.
        document.body.classList.add("is-resizing");
        const move = (ev: PointerEvent) => onResize(startWidth + (ev.clientX - startX));
        const up = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
          setDragging(false);
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
          document.body.classList.remove("is-resizing");
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      }}
    />
  );
}

function PanelSlot({
  spec,
  width,
  children,
  onResize,
  onReset,
}: {
  spec: PanelSpec;
  width: number;
  children: ReactNode;
  onResize: (width: number) => void;
  onReset: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  return (
    <>
      <div
        ref={ref}
        data-panel={spec.id}
        style={{ width, minWidth: width }}
        className={cn(
          "h-full shrink-0 overflow-hidden rounded-xl border border-border bg-panel shadow-panel",
          spec.fill && "grow",
        )}
      >
        {children}
      </div>
      <ResizeHandle spec={spec} panelRef={ref} onResize={onResize} onReset={onReset} />
    </>
  );
}

/** Shift + mouse wheel scrolls the workspace sideways, so a plain mouse can
 * move between panels without the horizontal scrollbar. Ctrl/Cmd + wheel is
 * deliberately left alone — browsers use it for zoom. */
function useShiftWheelScroll(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      // Only plain Shift + wheel; Ctrl/Cmd (zoom) and Alt combos are left alone.
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      // Nothing to scroll sideways: keep the normal Shift+wheel behaviour.
      if (el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      e.stopPropagation(); // Monaco and other panels must not scroll too.
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1;
      // Shift+wheel arrives as deltaX on some systems (macOS) and as deltaY on others.
      el.scrollLeft +=
        (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;
    };
    // Capture + non-passive: runs before the editor's own wheel handling
    // (Monaco would otherwise scroll its own content sideways).
    el.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true });
  }, [ref]);
}

export function Workspace({ panels }: { panels: Record<PanelId, ReactNode> }) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  useShiftWheelScroll(scrollerRef);
  const layout = useContext(WorkspaceLayoutContext);
  if (!layout) throw new Error("Workspace must be used within a WorkspaceProvider");
  const { widths, setWidths, hidden } = layout;
  const visible = PANELS.filter((p) => !hidden.has(p.id));

  return (
    <div
      ref={scrollerRef}
      data-workspace-scroller
      className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-2 pb-2"
    >
      <div className="flex h-full min-w-full w-max">
        {visible.map((spec) => (
          <PanelSlot
            key={spec.id}
            spec={spec}
            width={widths[spec.id] ?? spec.defaultWidth}
            onResize={(w) =>
              setWidths((prev) => ({
                ...prev,
                [spec.id]: Math.max(spec.minWidth, Math.round(w)),
              }))
            }
            onReset={() =>
              setWidths((prev) => ({ ...prev, [spec.id]: spec.defaultWidth }))
            }
          >
            {panels[spec.id]}
          </PanelSlot>
        ))}
      </div>
    </div>
  );
}
