"use client";

import {
  BookOpen,
  Bot,
  Code2,
  Files,
  type LucideIcon,
  MonitorPlay,
  SquareTerminal,
  TextQuote,
} from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { usePlayground } from "@/context/playground-context";
import { useFontZoom } from "@/hooks/use-font-zoom";
import {
  arrange,
  closePanel,
  DEFAULT_LAYOUT,
  type Divider,
  DOCK_IDS,
  type DockId,
  firstLayout,
  frontOf,
  inDock,
  type Layout,
  type LayoutChange,
  MIN_PX,
  movePanel,
  openPanel,
  PANEL_IDS,
  type PanelId,
  programLayout,
  type SizeKey,
  sanitizeLayout,
  TRACK,
  toggleDock,
} from "@/lib/layout";
import { EDITOR_FONT_SIZE } from "@/lib/monaco/font";
import { cn } from "@/lib/utils";

export interface PanelInfo {
  id: PanelId;
  label: string;
  /** What it is for, shown in Settings. */
  about: string;
  icon: LucideIcon;
}

const PANEL_INFO: Record<PanelId, Omit<PanelInfo, "id">> = {
  files: {
    label: "Explorer",
    about: "The project's files and folders.",
    icon: Files,
  },
  editor: { label: "Editor", about: "Where you write the code.", icon: Code2 },
  output: { label: "Preview", about: "Your page, live.", icon: MonitorPlay },
  console: {
    label: "Console",
    about: "Messages and errors from your page.",
    icon: TextQuote,
  },
  terminal: {
    label: "Terminal",
    about: "A shell for your project: node, npm and more.",
    icon: SquareTerminal,
  },
  ai: {
    label: "Agent",
    about:
      "An AI helper that can edit a file. Your code is sent to Pollinations AI, so leave out passwords.",
    icon: Bot,
  },
  theory: { label: "Theory", about: "Lesson notes next to the code.", icon: BookOpen },
};

const STORAGE_KEY = "playground:v4:layout";
/** Programs have other panels than web pages, so their layout is kept apart. */
const PROGRAM_STORAGE_KEY = "playground:v4:layout:programs";
const WRAP_KEY = "playground:v2:word-wrap";

function readJson(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered, still applied.
  }
}

interface Runner {
  running: boolean;
  stop: () => void;
}

interface WorkspaceContextValue {
  layout: Layout;
  /** Panels this language has, in display order. */
  panels: PanelInfo[];
  /** The panel covering the whole workspace, if any. */
  maximized: PanelId | null;
  /** The panel being dragged to another dock. */
  dragging: PanelId | null;
  setDragging: (id: PanelId | null) => void;
  isVisible: (id: PanelId) => boolean;
  /** Switched on, though maybe behind another tab. */
  isOpen: (id: PanelId) => boolean;
  open: (id: PanelId) => void;
  close: (id: PanelId) => void;
  isDockOpen: (dock: DockId) => boolean;
  toggleDock: (dock: DockId) => void;
  move: (id: PanelId, dock: DockId) => void;
  toggleMaximize: (id: PanelId) => void;
  /** Without a size: what it was on the first visit. */
  resize: (key: SizeKey, size?: number) => void;
  applyLayout: (layout: LayoutChange) => void;
  /** A preset as it looks with this language's panels. */
  fullLayout: (layout: LayoutChange) => Layout;
  /** Runs the code and makes sure its result is on screen. */
  run: () => void;
  /** Set by the terminal, so Run can turn into Stop anywhere. */
  runner: Runner | null;
  setRunner: (runner: Runner | null) => void;
  fontSize: number;
  zoomFont: (step: 1 | -1 | 0) => void;
  wordWrap: boolean;
  setWordWrap: (on: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within a WorkspaceProvider");
  return ctx;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { state, lang, actions } = usePlayground();
  // Web pages show in the preview and have a console; programs run in the terminal.
  const isWeb = lang.kind === "web";
  const result: PanelId = isWeb ? "output" : "terminal";
  const storageKey = isWeb ? STORAGE_KEY : PROGRAM_STORAGE_KEY;
  const first = () => firstLayout(isWeb, window.innerWidth, window.innerHeight);
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);
  const fullLayout = (next: LayoutChange) => {
    const full = { ...DEFAULT_LAYOUT, ...next, size: { ...layout.size, ...next.size } };
    return isWeb ? full : programLayout(full);
  };
  // Saving starts once the stored layout is in, so defaults never overwrite it.
  const [restored, setRestored] = useState(false);
  const [maximized, setMaximized] = useState<PanelId | null>(null);
  const [dragging, setDragging] = useState<PanelId | null>(null);
  const [runner, setRunner] = useState<Runner | null>(null);
  const [wordWrap, setWrap] = useState(true);
  const { size: fontSize, zoom: zoomFont } = useFontZoom({
    storageKey: "playground:editor-font-size",
    defaultSize: EDITOR_FONT_SIZE,
  });

  const restore = useEffectEvent(() => {
    const own = readJson(storageKey);
    setLayout(own ? sanitizeLayout(own) : first());
  });
  useLayoutEffect(() => {
    restore();
    setWrap(readJson(WRAP_KEY) !== false);
    setRestored(true);
  }, []);
  useEffect(() => {
    if (restored) writeJson(storageKey, layout);
  }, [layout, restored, storageKey]);

  const panels = PANEL_IDS.filter(
    (id) => isWeb || (id !== "output" && id !== "console"),
  ).map((id) => ({
    id,
    ...PANEL_INFO[id],
    ...(id === "terminal" &&
      !isWeb && { about: "Runs your code, shows its output and asks for input." }),
  }));
  const ids = panels.map((p) => p.id);

  function isVisible(id: PanelId) {
    if (maximized) return maximized === id;
    return frontOf(layout, layout.dock[id], ids) === id;
  }
  const isDockOpen = (dock: DockId) =>
    maximized ? layout.dock[maximized] === dock : inDock(layout, dock, ids).length > 0;
  function open(id: PanelId) {
    // Another tab of the maximized panel takes its place.
    setMaximized((m) => (m && layout.dock[m] === layout.dock[id] ? id : null));
    setLayout((l) => openPanel(l, id));
  }

  // A file was opened, wherever that was asked for: the editor shows it.
  const showEditor = useEffectEvent(() => open("editor"));
  useEffect(() => {
    if (state.fileOpens) showEditor();
  }, [state.fileOpens]);

  const value: WorkspaceContextValue = {
    layout,
    panels,
    maximized,
    dragging,
    setDragging,
    isVisible,
    isOpen: (id) => layout.open.includes(id),
    open,
    close: (id) => {
      setMaximized(null);
      setLayout((l) => closePanel(l, id));
    },
    isDockOpen,
    toggleDock: (dock) => {
      setMaximized(null);
      // Behind a maximized panel the dock may be open already.
      if (isDockOpen(dock) || !inDock(layout, dock, ids).length)
        setLayout((l) => toggleDock(l, dock, ids));
    },
    move: (id, dock) => {
      setMaximized(null);
      setLayout((l) => movePanel(l, id, dock));
    },
    toggleMaximize: (id) => setMaximized((m) => (m === id ? null : id)),
    resize: (key, size = first().size[key]) =>
      setLayout((l) => ({ ...l, size: { ...l.size, [key]: size } })),
    applyLayout: (next) => {
      setMaximized(null);
      setLayout(fullLayout(next));
    },
    fullLayout,
    run: () => {
      if (!isVisible(result)) open(result);
      actions.refresh();
    },
    runner,
    setRunner,
    fontSize,
    zoomFont,
    wordWrap,
    setWordWrap: (on) => {
      setWrap(on);
      writeJson(WRAP_KEY, on);
    },
  };

  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}

/* ------------------------------------------------------------------ */
/* Dividers                                                            */
/* ------------------------------------------------------------------ */

const KEYBOARD_STEP = 20;

const DIVIDER_LABELS: Record<SizeKey, string> = {
  left: "Resize the side bar",
  right: "Resize the editor groups",
  bottom: "Resize the bottom panel",
  aux: "Resize the secondary side bar",
};

function DividerHandle({
  divider,
  gridRef,
}: {
  divider: Divider;
  gridRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { layout, resize, toggleDock } = useWorkspace();
  const [active, setActive] = useState(false);
  const { key, axis, sign, rest, restMin } = divider;
  const horizontal = axis === "x";

  /** Starts a change from what is on screen now. The result sets a new size in px,
   * and says no when that is so small that the dock should close. */
  function begin() {
    const style = getComputedStyle(gridRef.current as Element);
    const tracks = (horizontal ? style.gridTemplateColumns : style.gridTemplateRows)
      .split(" ")
      .map(Number.parseFloat);
    const start = tracks[TRACK[key]];
    const others = rest.reduce((sum, i) => sum + tracks[i], 0);
    const min = key === "right" ? MIN_PX.group : MIN_PX[key];
    return (change: number) => {
      const size = start + change * sign;
      if (key !== "right" && size < Math.min(min, start) / 2) return false;
      const px = Math.round(Math.max(min, Math.min(size, start + others - restMin)));
      resize(key, key === "right" ? Math.min(0.9, px / (start + others)) : px);
      return true;
    };
  }

  const percent = key === "right";
  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> can't be focused/dragged; this is the ARIA window-splitter pattern.
    <div
      role="separator"
      aria-orientation={horizontal ? "vertical" : "horizontal"}
      aria-label={DIVIDER_LABELS[key]}
      aria-valuemin={0}
      aria-valuemax={percent ? 100 : horizontal ? window.innerWidth : window.innerHeight}
      aria-valuenow={Math.round(layout.size[key] * (percent ? 100 : 1))}
      tabIndex={0}
      data-axis={axis}
      data-divider={key}
      data-dragging={active}
      style={{ gridArea: divider.area }}
      className="divider"
      onDoubleClick={() => resize(key)}
      // No text selection: the browser would drag that the next time.
      onMouseDown={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const back = horizontal ? "ArrowLeft" : "ArrowUp";
        const forward = horizontal ? "ArrowRight" : "ArrowDown";
        if (e.key !== back && e.key !== forward) return;
        e.preventDefault();
        begin()(e.key === forward ? KEYBOARD_STEP : -KEYBOARD_STEP);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const from = horizontal ? e.clientX : e.clientY;
        const change = begin();
        setActive(true);
        // Iframes would swallow the pointer mid-drag.
        document.body.classList.add("is-resizing");
        const move = (ev: PointerEvent) => {
          if (change((horizontal ? ev.clientX : ev.clientY) - from)) return;
          end();
          if (key !== "right") toggleDock(key);
        };
        const end = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("lostpointercapture", end);
          setActive(false);
          document.body.classList.remove("is-resizing");
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("lostpointercapture", end);
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Dragging a panel to another dock                                    */
/* ------------------------------------------------------------------ */

export const DOCK_LABELS: Record<DockId, string> = {
  left: "Side bar",
  main: "Main editor group",
  right: "Second editor group",
  bottom: "Bottom panel",
  aux: "Secondary side bar",
};

interface Drop {
  dock: DockId;
  /** The panel it joins as a tab, if that place is taken. */
  joins?: PanelId;
  box: { left: number; top: number; width: number; height: number };
}

/** Where a panel let go at x, y lands: on a panel it becomes a tab there; near
 * an edge that has nothing beyond it, it gets that place to itself. */
function dropAt(
  grid: HTMLElement,
  x: number,
  y: number,
  dragged: PanelId,
  layout: Layout,
  available: PanelId[],
): Drop | null {
  const hit = [...grid.querySelectorAll<HTMLElement>("[data-panel]:not([hidden])")].find(
    (el) => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    },
  );
  if (!hit) return null;
  const over = hit.dataset.panel as PanelId;
  const free = (dock: DockId) => !inDock(layout, dock, available).length;
  const dock = layout.dock[over];

  const all = grid.getBoundingClientRect();
  const r = hit.getBoundingClientRect();
  const { left, top, width, height } = r;
  const fx = (x - left) / width;
  const fy = (y - top) / height;
  const inEditors = dock === "main" || dock === "right";
  const upper = { left, top, width, height: height * 0.35 };
  const only = DOCK_IDS.every((d) => d === dock || free(d));

  if (free("left") && x < all.left + 48)
    return {
      dock: "left",
      box: { left: all.left, top: all.top, width: all.width * 0.2, height: all.height },
    };
  if (free("aux") && x > all.right - 48)
    return {
      dock: "aux",
      box: {
        left: all.right - all.width * 0.2,
        top: all.top,
        width: all.width * 0.2,
        height: all.height,
      },
    };
  // A side bar that fills the workspace makes room for the editors.
  if (only && ((dock === "left" && fx > 0.7) || (dock === "aux" && fx < 0.3)))
    return {
      dock: "main",
      box: {
        left: dock === "left" ? left + width * 0.3 : left,
        top,
        width: width * 0.7,
        height,
      },
    };
  if (free("bottom") && inEditors && y > all.bottom - 32) {
    // Under both editor groups, between the side bars.
    const edge = (key: string, side: "left" | "right") =>
      grid.querySelector(`[data-divider=${key}]`)?.getBoundingClientRect()[side];
    const from = edge("left", "right") ?? all.left;
    const to = edge("aux", "left") ?? all.right;
    const h = all.height * 0.3;
    return {
      dock: "bottom",
      box: { left: from, top: all.bottom - h, width: to - from, height: h },
    };
  }
  if (dock === "bottom" && free("main") && free("right") && fy < 0.3)
    return { dock: "main", box: upper };
  if (over === dragged && inDock(layout, dock, available).length === 1) return null;
  const half = { top, width: width * 0.5, height };
  if (dock === "main" && fx > 0.8 && free("right"))
    return { dock: "right", box: { ...half, left: left + width * 0.5 } };
  if (dock === "right" && fx < 0.2 && free("main"))
    return { dock: "main", box: { ...half, left } };
  if (over === dragged || layout.dock[dragged] === dock) return null;
  return { dock: layout.dock[over], joins: over, box: { left, top, width, height } };
}

function DropZones({
  panel,
  gridRef,
}: {
  panel: PanelId;
  gridRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { layout, panels, move, setDragging } = useWorkspace();
  const [drop, setDrop] = useState<Drop | null>(null);

  const find = (e: PointerEvent) =>
    gridRef.current &&
    dropAt(
      gridRef.current,
      e.clientX,
      e.clientY,
      panel,
      layout,
      panels.map((p) => p.id),
    );
  const onMove = useEffectEvent((e: PointerEvent) => setDrop(find(e)));
  const onUp = useEffectEvent((e: PointerEvent) => {
    const at = find(e);
    if (at) move(panel, at.dock);
    setDragging(null);
  });
  const cancel = useEffectEvent(() => setDragging(null));

  // On the window: a finger's events keep going to the tab it started on.
  useEffect(() => {
    const move = (e: PointerEvent) => onMove(e);
    const up = (e: PointerEvent) => onUp(e);
    const stop = () => cancel();
    // Escape calls the drag off.
    const key = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const name = (id: PanelId) => panels.find((p) => p.id === id)?.label;
  return (
    <div className="fixed inset-0 z-50 cursor-grabbing">
      {drop && (
        <div
          style={drop.box}
          className="absolute flex items-center justify-center border-2 border-primary bg-background/80 p-2 text-center text-sm font-medium"
        >
          {drop.joins
            ? `Add ${name(panel)} as a tab with ${name(drop.joins)}`
            : `${name(panel)}: ${DOCK_LABELS[drop.dock]}`}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Workspace                                                           */
/* ------------------------------------------------------------------ */

export function Workspace({ panels }: { panels: Record<PanelId, ReactNode> }) {
  const ws = useWorkspace();
  const { layout, maximized, dragging } = ws;
  const gridRef = useRef<HTMLDivElement | null>(null);
  const ids = ws.panels.map((p) => p.id);
  const { columns, rows, areas, dividers } = arrange(layout, ids);
  /** The two editor groups are one card, with a line between them. */
  const split = !maximized && dividers.some((d) => d.key === "right");

  // Once opened a panel stays mounted (hidden), so closing or moving it never
  // loses its state. The one that runs the code always is.
  const [mounted, setMounted] = useState<Set<PanelId>>(
    () => new Set(["output", "terminal"]),
  );
  const missing = ids.filter((id) => (areas[id] || maximized === id) && !mounted.has(id));
  if (missing.length) setMounted(new Set([...mounted, ...missing]));

  const visible = Object.keys(areas).length > 0;
  return (
    <main
      ref={gridRef}
      aria-label="Workspace"
      className="relative grid min-h-0 min-w-0 flex-1"
      style={{ gridTemplateColumns: columns, gridTemplateRows: rows }}
    >
      {ids
        .filter((id) => mounted.has(id) || areas[id])
        .map((id) => {
          const area = maximized
            ? maximized === id
              ? "1 / 1 / -1 / -1"
              : null
            : areas[id];
          return (
            <div
              key={id}
              data-panel={id}
              hidden={!area}
              style={{ gridArea: area ?? undefined }}
              className={cn(
                "@container min-h-0 min-w-0 overflow-hidden rounded-2xl border border-(--card-edge) bg-(--surface) text-card-foreground",
                id === "editor"
                  ? "[--surface:var(--card)]"
                  : "[--surface:var(--background)]",
                split && layout.dock[id] === "main" && "rounded-r-none border-r-0",
                split && layout.dock[id] === "right" && "rounded-l-none border-l-0",
                // One card with the activity bar.
                layout.dock[id] === "left" && "rounded-l-none border-l-0",
              )}
            >
              {panels[id]}
            </div>
          );
        })}
      {!maximized &&
        dividers.map((d) => <DividerHandle key={d.key} divider={d} gridRef={gridRef} />)}
      {!visible && !maximized && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-sm text-muted-foreground">
            All panels are closed. Pick one to start.
          </p>
          <div className="flex max-w-lg flex-wrap justify-center gap-2">
            {ws.panels.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => ws.open(id)}
                className="flex h-10 items-center gap-2 rounded-md bg-panel px-3.5 text-[13px] shadow-panel outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon className="size-4 text-muted-foreground" />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {dragging && <DropZones panel={dragging} gridRef={gridRef} />}
    </main>
  );
}

/** Tabs of the dock a panel is in: usually just the panel itself. */
export function useDockTabs(id: PanelId): PanelInfo[] {
  const { layout, panels } = useWorkspace();
  const self = panels.filter((p) => p.id === id);
  const ids = inDock(
    layout,
    layout.dock[id],
    panels.map((p) => p.id),
  );
  return ids.includes(id) ? panels.filter((p) => ids.includes(p.id)) : self;
}
