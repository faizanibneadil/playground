"use client";

import {
  BookOpen,
  Bot,
  Code2,
  FolderTree,
  type LucideIcon,
  MonitorPlay,
} from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Horizontal workspace of panel cards.
 *
 * Every panel has its own width in pixels. Dragging a handle resizes only the
 * panel on its left — the panels to the right just move over — so making a
 * panel bigger grows the workspace and it scrolls horizontally instead of
 * squeezing its neighbours. The editor (the `fill` panel) also stretches to
 * use any spare width (or, with the editor closed, the last open panel).
 * Every panel — the editor too — can be closed (X); it then stays in place
 * as a rail (icon + vertical label) that reopens it, like a horizontal
 * accordion. Widths and
 * visibility are remembered in localStorage.
 *
 * Phones (narrower than COMPACT_BELOW, or in landscape: a short touch
 * screen) get a different layout: every panel is
 * always open and exactly one screen wide (default = min = max = the device
 * width), with no rails, resize handles, close or maximize buttons. Swiping
 * left / right moves one panel at a time, and a pager bar under the panels
 * names them and jumps to one on tap. The desktop layout is unchanged.
 */

export type PanelId = "files" | "editor" | "output" | "ai" | "theory";

export interface PanelSpec {
  id: PanelId;
  label: string;
  /** Shown on the collapsed rail, in a tinted badge like the open headers. */
  icon: LucideIcon;
  /** Badge tint (background + icon colour). */
  iconClass: string;
  defaultWidth: number;
  minWidth: number;
  /** Upper bound for resizing (and for filling spare width). */
  maxWidth?: number;
  /** Never wider than the screen (also the size "maximize" uses). */
  maxScreen?: boolean;
  /** Stretches to fill free space (the editor). */
  fill?: boolean;
}

export const PANELS: PanelSpec[] = [
  {
    id: "files",
    label: "Files",
    icon: FolderTree,
    iconClass: "bg-success/12 text-success",
    defaultWidth: 220,
    minWidth: 170,
  },
  // Editor, AI Chat and Theory: from a small phone (320px) up to the screen.
  {
    id: "editor",
    label: "Editor",
    icon: Code2,
    iconClass: "bg-primary/12 text-primary",
    defaultWidth: 400,
    minWidth: 320,
    maxScreen: true,
    fill: true,
  },
  // Between a small phone (320px) and a Full HD TV screen (1920px) wide.
  {
    id: "output",
    label: "Preview / Output",
    icon: MonitorPlay,
    iconClass: "bg-primary/12 text-primary",
    defaultWidth: 430,
    minWidth: 320,
    maxWidth: 1920,
    maxScreen: true,
  },
  {
    id: "ai",
    label: "Agent",
    icon: Bot,
    iconClass: "bg-primary/12 text-primary",
    defaultWidth: 320,
    minWidth: 320,
    maxScreen: true,
  },
  {
    id: "theory",
    label: "Theory",
    icon: BookOpen,
    iconClass: "bg-css-accent/12 text-css-accent",
    defaultWidth: 400,
    minWidth: 320,
    maxScreen: true,
  },
];

// v4: closed panels became rails and AI Chat starts closed — old layouts reset.
const STORAGE_KEY = "playground:workspace:v4";
/** Files, Editor and Preview/Output start open; Theory opens when a project
 * has notes (see Playground). */
const DEFAULT_HIDDEN: PanelId[] = ["ai", "theory"];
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

/** A layout with every panel closed is never restored — it would open a
 * language with nothing on screen. */
const isAllHidden = (hidden: Iterable<PanelId>) =>
  PANELS.every((p) => new Set(hidden).has(p.id));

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
  /** True while the panel is as wide as the screen. */
  isMaximized: (id: PanelId) => boolean;
  /** Screen-wide panel (scrolled into view), or back to its previous width. */
  toggleMaximize: (id: PanelId) => void;
  /** True while this maximized panel is locked (no sideways scrolling). */
  isLocked: (id: PanelId) => boolean;
  /** Locks / unlocks a maximized panel. Never automatic: the user decides. */
  toggleLock: (id: PanelId) => void;
  /** Phone layout: every panel open, one screen wide, swiped between. */
  compact: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within a WorkspaceProvider");
  return ctx;
}

/** Horizontal padding of the workspace (px-2 on each side). */
const WORKSPACE_GUTTER = 16;
/** Below this window width (phones) every panel is one screen wide and the
 * workspace snaps from panel to panel as you swipe. */
const COMPACT_BELOW = 640;
/** Touch screens this short are phones in landscape: also the phone layout,
 * however wide they are (tablets are taller than this). */
const COMPACT_LANDSCAPE = "(pointer: coarse) and (max-height: 500px)";

/** True on a touch screen shorter than COMPACT_LANDSCAPE (false while
 * prerendering). */
function useShortTouchScreen() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(COMPACT_LANDSCAPE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(COMPACT_LANDSCAPE).matches,
    () => false,
  );
}

/** The window's width (infinite while prerendering: the desktop layout). */
function useViewportWidth() {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("resize", onChange);
      return () => window.removeEventListener("resize", onChange);
    },
    () => window.innerWidth,
    () => Number.POSITIVE_INFINITY,
  );
}

const maxWidthOf = (spec: PanelSpec, screen: number) =>
  Math.min(
    spec.maxWidth ?? Number.POSITIVE_INFINITY,
    spec.maxScreen ? screen : Number.POSITIVE_INFINITY,
  );

const clampWidth = (spec: PanelSpec, w: number, screen: number) =>
  Math.min(maxWidthOf(spec, screen), Math.max(spec.minWidth, w));

const specOf = (id: PanelId) => PANELS.find((p) => p.id === id) as PanelSpec;

/** Brings a panel's left edge to the left of the visible workspace. */
function scrollPanelIntoView(id: PanelId, behavior: ScrollBehavior = "smooth") {
  requestAnimationFrame(() => {
    const panel = document.querySelector<HTMLElement>(`[data-panel="${id}"]`);
    const scroller = panel?.closest<HTMLElement>("[data-workspace-scroller]");
    if (!panel || !scroller) return;
    const offset =
      panel.getBoundingClientRect().left -
      scroller.getBoundingClientRect().left -
      WORKSPACE_GUTTER / 2;
    scroller.scrollBy({ left: offset, behavior });
  });
}

/** Scrolls the workspace just enough to show all of an element that was
 * just opened (it may grow past the right edge); one wider than the view
 * is shown from its left edge. */
export function revealInWorkspace(selector: string) {
  // Two frames: React renders the opened panel, then layout settles.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(selector);
      const scroller = el?.closest<HTMLElement>("[data-workspace-scroller]");
      if (!el || !scroller) return;
      const box = el.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      const pad = WORKSPACE_GUTTER / 2;
      const overRight = box.right + pad - view.right;
      const overLeft = box.left - pad - view.left;
      if (overLeft < 0) scroller.scrollBy({ left: overLeft, behavior: "smooth" });
      else if (overRight > 0)
        scroller.scrollBy({ left: Math.min(overRight, overLeft), behavior: "smooth" });
    }),
  );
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
  const viewport = useViewportWidth();
  // Width a panel can take on screen: the window minus the workspace gutter.
  const screen = viewport - WORKSPACE_GUTTER;
  const shortTouchScreen = useShortTouchScreen();
  const compact = viewport < COMPACT_BELOW || shortTouchScreen;
  // Width before maximizing, to restore on the second click.
  const beforeMaximize = useRef<Partial<Record<PanelId, number>>>({});
  const [locked, setLocked] = useState<PanelId | null>(null);
  // The phone layout's current page. Kept here, not in CompactWorkspace, so
  // it survives that layout being remounted (e.g. crossing COMPACT_BELOW).
  const compactPage = useRef("editor");

  const maximized = (id: PanelId) => {
    const spec = specOf(id);
    const target = clampWidth(spec, screen, screen);
    return Math.abs(clampWidth(spec, widths[id], screen) - target) <= 1;
  };
  // A lock only holds while its panel is open and still screen-wide. Leaving
  // full screen in any way (restore button, drag, window resize, close)
  // unlocks it, so nobody has to unlock first and then restore.
  const activeLock = locked && !hidden.has(locked) && maximized(locked) ? locked : null;
  useEffect(() => {
    if (locked && !activeLock) setLocked(null);
  }, [locked, activeLock]);

  // Restore after mount (localStorage doesn't exist during prerendering).
  useEffect(() => {
    const stored = readStored();
    if (stored) {
      // A screen-wide width is a full-screen state, not a size to restore:
      // panels start at their normal width again after a reload.
      const fullScreen = window.innerWidth - WORKSPACE_GUTTER;
      const saved = Object.fromEntries(
        Object.entries(stored.widths).filter(([, w]) => (w ?? 0) < fullScreen - 1),
      );
      setWidths((w) => ({ ...w, ...saved }));
      if (!isAllHidden(stored.hidden)) setHidden(new Set(stored.hidden));
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    writeStored({ widths, hidden: isAllHidden(hidden) ? DEFAULT_HIDDEN : [...hidden] });
  }, [widths, hidden, restored]);

  // Functional update, so several open/close calls in a row all apply.
  const setOpen = (id: PanelId, open: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (open) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Leaves full screen: unlock, then back to the width it had before. */
  const restoreWidth = (id: PanelId) => {
    const spec = specOf(id);
    const target = clampWidth(spec, screen, screen);
    if (locked === id) setLocked(null);
    const previous = beforeMaximize.current[id] ?? spec.defaultWidth;
    delete beforeMaximize.current[id];
    setWidths((w) => ({
      ...w,
      [id]: Math.abs(previous - target) <= 1 ? spec.defaultWidth : previous,
    }));
  };

  // Phones: every panel is always open and one screen wide. Opening one only
  // swipes to it; closing and maximizing don't apply (the stored desktop
  // layout is left as it was).
  const value: WorkspaceContextValue = compact
    ? {
        isOpen: () => true,
        open: (id) => scrollPanelIntoView(id),
        close: () => {},
        toggle: (id) => scrollPanelIntoView(id),
        isMaximized: () => false,
        toggleMaximize: () => {},
        isLocked: () => false,
        toggleLock: () => {},
        compact,
      }
    : {
        isOpen: (id) => !hidden.has(id),
        open: (id) => {
          if (hidden.has(id)) revealInWorkspace(`[data-panel="${id}"]`);
          setOpen(id, true);
        },
        close: (id) => {
          // A full-screen panel (locked or not) goes back to its earlier width
          // when closed, so it doesn't reopen screen-wide.
          if (maximized(id)) restoreWidth(id);
          setOpen(id, false);
        },
        toggle: (id) => {
          if (hidden.has(id)) revealInWorkspace(`[data-panel="${id}"]`);
          setOpen(id, hidden.has(id));
        },
        isMaximized: maximized,
        toggleMaximize: (id) => {
          const spec = specOf(id);
          const current = clampWidth(spec, widths[id], screen);
          const target = clampWidth(spec, screen, screen);
          if (Math.abs(current - target) <= 1) {
            restoreWidth(id);
            return;
          }
          beforeMaximize.current[id] = current;
          setLocked(null); // the view moves to this panel
          setWidths((w) => ({ ...w, [id]: target }));
          scrollPanelIntoView(id);
        },
        isLocked: (id) => activeLock === id,
        toggleLock: (id) => {
          if (activeLock === id) {
            setLocked(null);
          } else if (maximized(id)) {
            // Line the panel up with the screen, then hold it there.
            scrollPanelIntoView(id, "instant");
            setLocked(id);
          }
        },
        compact,
      };

  return (
    <WorkspaceContext value={value}>
      <WorkspaceLayoutContext
        value={{
          widths,
          setWidths,
          hidden,
          screen,
          viewport,
          compact,
          compactPage,
          locked: activeLock !== null,
        }}
      >
        {children}
      </WorkspaceLayoutContext>
    </WorkspaceContext>
  );
}

const WorkspaceLayoutContext = createContext<{
  widths: Record<PanelId, number>;
  setWidths: React.Dispatch<React.SetStateAction<Record<PanelId, number>>>;
  hidden: Set<PanelId>;
  screen: number;
  /** The window's full width (a phone panel is exactly this wide). */
  viewport: number;
  /** Phone layout (see COMPACT_BELOW). */
  compact: boolean;
  /** Id of the page the phone layout shows (survives a remount). */
  compactPage: React.RefObject<string>;
  /** A maximized panel is locked: the workspace doesn't scroll sideways. */
  locked: boolean;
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
      aria-valuemax={spec.maxWidth}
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
  fill,
  width,
  maxWidth,
  children,
  onResize,
  onReset,
}: {
  spec: PanelSpec;
  fill: boolean;
  width: number;
  maxWidth: number;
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
        style={{
          width,
          minWidth: width,
          maxWidth: Number.isFinite(maxWidth) ? maxWidth : undefined,
        }}
        className={cn(
          "h-full shrink-0 overflow-hidden rounded-xl border border-border bg-panel shadow-panel",
          fill && "grow",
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
function useShiftWheelScroll(
  ref: React.RefObject<HTMLDivElement | null>,
  locked: boolean,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || locked) return; // locked: no sideways scrolling at all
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
  }, [ref, locked]);
}

/**
 * A closed panel, kept in its place like a collapsed horizontal accordion:
 * a slim card with the panel's header badge and a vertical label. Hovering
 * only tints it; clicking opens the panel.
 */
export function PanelRail({
  icon: Icon,
  iconClass,
  badge,
  label,
  onOpen,
  railId,
}: {
  icon?: LucideIcon;
  iconClass?: string;
  /** Replaces the icon badge (e.g. the current language's icon). */
  badge?: ReactNode;
  label: string;
  onOpen: () => void;
  railId: string;
}) {
  return (
    <button
      type="button"
      data-rail={railId}
      onClick={onOpen}
      aria-label={`Open ${label} panel`}
      title={`Open ${label}`}
      className="mr-1.5 flex h-full w-10 shrink-0 flex-col items-center gap-3 rounded-xl border border-border bg-panel pt-2.5 text-foreground shadow-panel outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      {badge ?? (
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md",
            iconClass,
          )}
        >
          {Icon && <Icon className="size-3.5" />}
        </span>
      )}
      <span className="text-xs font-semibold whitespace-nowrap [writing-mode:vertical-rl]">
        {label}
      </span>
    </button>
  );
}

export function Workspace({
  panels,
  rails,
  leading,
  trailing,
}: {
  panels: Record<PanelId, ReactNode>;
  /** Per-project rail overrides (e.g. "Preview" with a globe vs "Output"). */
  rails?: Partial<Record<PanelId, { label?: string; icon?: LucideIcon }>>;
  /** Fixed content before the first panel (the language list, when open). */
  leading?: ReactNode;
  /** Fixed content after the last panel (the shortcuts strip): not a panel —
   * never resized, closed or toggled. */
  trailing?: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const layout = useContext(WorkspaceLayoutContext);
  if (!layout) throw new Error("Workspace must be used within a WorkspaceProvider");
  const { widths, setWidths, hidden, screen, locked, compact } = layout;
  useShiftWheelScroll(scrollerRef, locked);
  const { open } = useWorkspace();
  if (compact)
    return <CompactWorkspace panels={panels} rails={rails} leading={leading} />;
  const visible = PANELS.filter((p) => !hidden.has(p.id));
  // The editor fills spare width; with it closed, the last open panel does.
  const filler = visible.find((p) => p.fill) ?? visible.at(-1);

  return (
    <div
      ref={scrollerRef}
      data-workspace-scroller
      data-locked={locked || undefined}
      className={cn(
        "min-h-0 flex-1 overflow-y-hidden px-2 pb-2",
        // Locked: the full-screen panel stays put; it still scrolls inside.
        locked ? "overflow-x-hidden" : "overflow-x-auto",
      )}
    >
      <div className="flex h-full min-w-full w-max">
        {leading}
        {PANELS.map((spec) =>
          hidden.has(spec.id) ? (
            <PanelRail
              key={spec.id}
              railId={spec.id}
              icon={rails?.[spec.id]?.icon ?? spec.icon}
              iconClass={spec.iconClass}
              label={rails?.[spec.id]?.label ?? spec.label}
              onOpen={() => open(spec.id)}
            />
          ) : (
            <PanelSlot
              key={spec.id}
              spec={spec}
              fill={spec === filler}
              width={clampWidth(spec, widths[spec.id] ?? spec.defaultWidth, screen)}
              maxWidth={maxWidthOf(spec, screen)}
              onResize={(w) =>
                setWidths((prev) => ({
                  ...prev,
                  [spec.id]: clampWidth(spec, Math.round(w), screen),
                }))
              }
              onReset={() =>
                setWidths((prev) => ({ ...prev, [spec.id]: spec.defaultWidth }))
              }
            >
              {panels[spec.id]}
            </PanelSlot>
          ),
        )}
        {trailing}
      </div>
    </div>
  );
}

/** A horizontal swipe shorter than this (px) is not a panel switch. */
const SWIPE_DISTANCE = 50;

/** Room (px) an element can still scroll sideways, back and forward. */
interface SideRoom {
  back: number;
  forward: number;
}

/** Elements that scroll sideways on their own instead of with overflow
 * (the Monaco editor: `overflow: hidden` and its own scroll position). */
const sideScrollers = new WeakMap<Element, () => SideRoom>();

/** Lets a swipe on the phone layout scroll `el` sideways before it moves to
 * the next panel. Returns the function that unregisters it. */
export function registerSideScroller(el: Element, room: () => SideRoom) {
  sideScrollers.set(el, room);
  return () => {
    sideScrollers.delete(el);
  };
}

/** Which ways `el` (or an element between it and the workspace) can still
 * scroll sideways: a swipe that way is for it, not a panel switch. Read
 * when the touch starts, so the swipe that reaches an edge doesn't also
 * switch panel; the next one does. */
function sideScrollRoom(el: Element | null, stop: Element) {
  const can = { back: false, forward: false };
  for (let node = el; node && node !== stop; node = node.parentElement) {
    const custom = sideScrollers.get(node);
    if (custom) {
      const room = custom();
      can.back ||= room.back > 1;
      can.forward ||= room.forward > 1;
      continue;
    }
    if (!(node instanceof HTMLElement) || node.scrollWidth <= node.clientWidth + 1)
      continue;
    const overflow = getComputedStyle(node).overflowX;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    can.back ||= node.scrollLeft > 1;
    can.forward ||= node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
  }
  return can;
}

/**
 * The phone layout: every panel open and exactly one screen wide, side by
 * side in a scroll-snapping row. Swiping left / right moves one panel; the
 * pager bar underneath shows where you are and jumps to a panel on tap.
 * The Languages & templates picker is the first page; the editor is the one
 * shown first.
 */
function CompactWorkspace({
  panels,
  rails,
  leading,
}: {
  panels: Record<PanelId, ReactNode>;
  rails?: Partial<Record<PanelId, { label?: string; icon?: LucideIcon }>>;
  leading?: ReactNode;
}) {
  const layout = useContext(WorkspaceLayoutContext);
  const width = layout?.viewport ?? 0;
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pages = [
    ...(leading ? [{ id: "languages", label: "Langs", node: leading }] : []),
    ...PANELS.map((spec) => ({
      id: spec.id as string,
      label: rails?.[spec.id]?.label ?? spec.label,
      node: panels[spec.id],
    })),
  ];
  // Starts on the page shown last (the editor at first).
  const [active, setActive] = useState(() => {
    const last = pages.findIndex((p) => p.id === layout?.compactPage.current);
    return Math.max(0, last >= 0 ? last : pages.findIndex((p) => p.id === "editor"));
  });
  const activeRef = useRef(active);
  activeRef.current = active;
  const activeId = pages[active]?.id;
  useEffect(() => {
    if (layout && activeId) layout.compactPage.current = activeId;
  }, [layout, activeId]);

  // Leaving a page drops its focus, so the phone keyboard opened by the
  // editor (or any field) doesn't stay up over the next page.
  useEffect(() => {
    const focused = document.activeElement;
    const page = focused?.closest("[data-compact] > [data-panel]");
    if (
      page &&
      page.getAttribute("data-panel") !== activeId &&
      focused instanceof HTMLElement
    )
      focused.blur();
  }, [activeId]);

  const goTo = (index: number, behavior: ScrollBehavior = "smooth") => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const i = Math.min(pages.length - 1, Math.max(0, index));
    scroller.scrollTo({ left: i * scroller.clientWidth, behavior });
    setActive(i);
  };

  // Start on the editor, and stay on the same page when the width changes
  // (rotating the phone).
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-align only when the page width changes.
  useLayoutEffect(() => {
    goTo(activeRef.current, "instant");
  }, [width]);

  // Track the page in view (native swipes, momentum, keyboard).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = Math.round(scroller.scrollLeft / Math.max(1, scroller.clientWidth));
        if (i !== activeRef.current) setActive(i);
      });
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Swipes over content that eats touch gestures (the Monaco editor) never
  // reach native scrolling: detect them here, in the capture phase, so a
  // left / right swipe anywhere moves one panel. Content that scrolls
  // sideways itself (long code lines, wide output, code blocks) keeps the
  // swipe until it reaches its edge.
  // biome-ignore lint/correctness/useExhaustiveDependencies: goTo only reads refs and the page count.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let start: {
      x: number;
      y: number;
      page: number;
      room: { back: boolean; forward: boolean };
    } | null = null;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        start = null;
        return;
      }
      const t = e.touches[0];
      start = {
        x: t.clientX,
        y: t.clientY,
        page: activeRef.current,
        room: sideScrollRoom(e.target as Element | null, scroller),
      };
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const from = start;
      start = null;
      if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      // Finger moving left = next panel.
      const forward = dx < 0;
      if (forward ? from.room.forward : from.room.back) return;
      goTo(from.page + (forward ? 1 : -1));
    };
    const onCancel = () => {
      start = null;
    };
    scroller.addEventListener("touchstart", onStart, { capture: true, passive: true });
    scroller.addEventListener("touchend", onEnd, { capture: true, passive: true });
    scroller.addEventListener("touchcancel", onCancel, { capture: true, passive: true });
    return () => {
      scroller.removeEventListener("touchstart", onStart, { capture: true });
      scroller.removeEventListener("touchend", onEnd, { capture: true });
      scroller.removeEventListener("touchcancel", onCancel, { capture: true });
    };
  }, [pages.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollerRef}
        data-workspace-scroller
        data-compact
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pages.map((page, i) => (
          <section
            key={page.id}
            data-panel={page.id}
            aria-roledescription="slide"
            aria-label={`${page.label} (${i + 1} of ${pages.length})`}
            style={{ width, minWidth: width, maxWidth: width }}
            className="h-full shrink-0 snap-start snap-always overflow-hidden border-y border-border bg-panel"
          >
            {page.node}
          </section>
        ))}
      </div>
      <nav
        aria-label="Panels"
        className="flex h-10 shrink-0 items-stretch overflow-x-auto border-t [@media(max-height:500px)]:h-8 border-border bg-background [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pages.map((page, i) => (
          <button
            key={page.id}
            type="button"
            aria-current={i === active || undefined}
            onClick={() => goTo(i)}
            className={cn(
              "relative min-w-0 flex-1 shrink-0 truncate px-1 text-[11px] font-medium outline-none transition-colors focus-visible:bg-accent",
              i === active
                ? "text-foreground after:absolute after:inset-x-3 after:top-0 after:h-0.5 after:rounded-full after:bg-primary"
                : "text-muted-foreground",
            )}
          >
            {page.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
