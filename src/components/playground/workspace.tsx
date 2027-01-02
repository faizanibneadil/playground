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
  useSyncExternalStore,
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
  frontOf,
  inDock,
  type Layout,
  type LayoutMode,
  MAX_SHARE,
  MIN_PX,
  movePanel,
  openPanel,
  PANEL_IDS,
  type PanelId,
  programLayout,
  sanitizeLayout,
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

/** In the side bar's colour, as in VS Code; the others look like the editor. */
const SIDE_PANELS: PanelId[] = ["files", "terminal", "console", "ai", "theory"];

const STORAGE_KEY = "playground:v3:layout";
/** Programs have other panels than web pages, so their layout is kept apart. */
const PROGRAM_STORAGE_KEY = "playground:v3:layout:programs";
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
  mode: LayoutMode;
  /** Phones held sideways. */
  landscape: boolean;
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
  resize: (divider: Divider, share: number) => void;
  applyLayout: (layout: Partial<Layout>) => void;
  /** A preset as it looks with this language's panels. */
  fullLayout: (layout: Partial<Layout>) => Layout;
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

/** "1440x900": a string, so the snapshot only changes with the size. */
function useWindowSize(): [number, number] {
  const size = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("resize", onChange);
      return () => window.removeEventListener("resize", onChange);
    },
    () => `${window.innerWidth}x${window.innerHeight}`,
    () => "1440x900",
  );
  const [w, h] = size.split("x").map(Number);
  return [w, h];
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { lang, actions } = usePlayground();
  const [width, height] = useWindowSize();
  // Web pages show in the preview and have a console; programs run in the terminal.
  const isWeb = lang.kind === "web";
  const result: PanelId = isWeb ? "output" : "terminal";
  const storageKey = isWeb ? STORAGE_KEY : PROGRAM_STORAGE_KEY;
  const fullLayout = (next: Partial<Layout>) => {
    const full = { ...DEFAULT_LAYOUT, ...next };
    return isWeb ? full : programLayout(full);
  };
  const [layout, setLayout] = useState<Layout>(() => fullLayout({}));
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
    // A first program starts from how the web workspace was arranged.
    setLayout(
      own ? sanitizeLayout(own) : fullLayout(sanitizeLayout(readJson(STORAGE_KEY))),
    );
  });
  useLayoutEffect(() => {
    restore();
    setWrap(readJson(WRAP_KEY) !== false);
    setRestored(true);
  }, []);
  useEffect(() => {
    if (restored) writeJson(storageKey, layout);
  }, [layout, restored, storageKey]);

  const mode: LayoutMode =
    width < 640 || height < 480
      ? "pair"
      : width < 1000 && height > width
        ? "stacked"
        : "columns";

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
    return mode === "pair"
      ? layout.pair.includes(id)
      : frontOf(layout, layout.dock[id], ids) === id;
  }
  const isDockOpen = (dock: DockId) =>
    maximized ? layout.dock[maximized] === dock : inDock(layout, dock, ids).length > 0;
  function open(id: PanelId) {
    // Another tab of the maximized panel takes its place.
    setMaximized((m) =>
      m && mode !== "pair" && layout.dock[m] === layout.dock[id] ? id : null,
    );
    setLayout((l) => openPanel(l, id, mode));
  }

  const value: WorkspaceContextValue = {
    layout,
    mode,
    landscape: width > height,
    panels,
    maximized,
    dragging,
    setDragging,
    isVisible,
    isOpen: (id) => (mode === "pair" ? layout.pair : layout.open).includes(id),
    open,
    close: (id) => {
      setMaximized(null);
      setLayout((l) => closePanel(l, id, mode));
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
      setLayout((l) => movePanel(l, id, dock, mode));
    },
    toggleMaximize: (id) => setMaximized((m) => (m === id ? null : id)),
    resize: ({ key }, share) =>
      setLayout((l) => ({ ...l, size: { ...l.size, [key]: share } })),
    applyLayout: (next) => {
      setMaximized(null);
      setLayout(fullLayout({ pair: layout.pair, ...next }));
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

const KEYBOARD_STEP = 0.02;

function DividerHandle({
  divider,
  gridRef,
}: {
  divider: Divider;
  gridRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { layout, resize } = useWorkspace();
  const [active, setActive] = useState(false);
  const { key, axis, sign } = divider;
  const horizontal = axis === "x";

  /** What the share is of, in px. */
  function extent() {
    if (!gridRef.current) return 1;
    const style = getComputedStyle(gridRef.current);
    const sizes = (horizontal ? style.gridTemplateColumns : style.gridTemplateRows)
      .split(" ")
      .map(Number.parseFloat)
      .slice(...(divider.tracks ?? []));
    return sizes.reduce((sum, px) => sum + px, 0) || 1;
  }
  const clampShare = (share: number) =>
    Math.min(MAX_SHARE[key], Math.max(MIN_PX[key] / extent(), share));

  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> can't be focused/dragged; this is the ARIA window-splitter pattern.
    <div
      role="separator"
      aria-orientation={horizontal ? "vertical" : "horizontal"}
      aria-label="Resize panels"
      aria-valuemin={0}
      aria-valuemax={MAX_SHARE[key] * 100}
      aria-valuenow={Math.round(layout.size[key] * 100)}
      tabIndex={0}
      data-axis={axis}
      data-divider={key}
      data-dragging={active}
      style={{ gridArea: divider.area }}
      className="divider"
      onDoubleClick={() => resize(divider, DEFAULT_LAYOUT.size[key])}
      onKeyDown={(e) => {
        const back = horizontal ? "ArrowLeft" : "ArrowUp";
        const forward = horizontal ? "ArrowRight" : "ArrowDown";
        if (e.key !== back && e.key !== forward) return;
        e.preventDefault();
        const step = (e.key === forward ? KEYBOARD_STEP : -KEYBOARD_STEP) * sign;
        resize(divider, clampShare(layout.size[key] + step));
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const total = extent();
        const from = horizontal ? e.clientX : e.clientY;
        const start = clampShare(layout.size[key]);
        setActive(true);
        // Iframes would swallow the pointer mid-drag.
        document.body.classList.add("is-resizing");
        const move = (ev: PointerEvent) => {
          const at = horizontal ? ev.clientX : ev.clientY;
          resize(divider, clampShare(start + ((at - from) / total) * sign));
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
  mode: LayoutMode,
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
  const lower = { left, top: top + height * 0.65, width, height: height * 0.35 };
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
  if (mode === "columns") {
    const half = { top, width: width * 0.5, height };
    if (dock === "main" && fx > 0.8 && free("right"))
      return { dock: "right", box: { ...half, left: left + width * 0.5 } };
    if (dock === "right" && fx < 0.2 && free("main"))
      return { dock: "main", box: { ...half, left } };
  } else {
    if (dock === "main" && fy > 0.7 && free("right"))
      return { dock: "right", box: lower };
    if (dock === "right" && fy < 0.3 && free("main")) return { dock: "main", box: upper };
  }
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
  const { mode, layout, panels, move, setDragging } = useWorkspace();
  const [drop, setDrop] = useState<Drop | null>(null);

  const find = (e: PointerEvent) =>
    gridRef.current &&
    dropAt(
      gridRef.current,
      e.clientX,
      e.clientY,
      panel,
      layout,
      mode,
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
  const { layout, mode, landscape, maximized, dragging } = ws;
  const gridRef = useRef<HTMLDivElement | null>(null);
  const ids = ws.panels.map((p) => p.id);
  const [width, height] = useWindowSize();

  // The on-screen keyboard leaves room for one panel: the one being typed in.
  const typing = mode === "pair" && width < 640 && height < 420 && width / height < 1.5;
  let shown = layout;
  if (typing && layout.pair.length > 1) {
    const focused = document.activeElement
      ?.closest("[data-panel]")
      ?.getAttribute("data-panel") as PanelId | null | undefined;
    shown = {
      ...layout,
      pair: [layout.pair.find((id) => id === focused) ?? layout.pair[0]],
    };
  }
  const { columns, rows, areas, dividers } = arrange(shown, mode, ids, landscape);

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
                "@container min-h-0 min-w-0 overflow-hidden bg-(--surface) text-card-foreground",
                SIDE_PANELS.includes(id)
                  ? "[--surface:var(--background)]"
                  : "[--surface:var(--card)]",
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
  const { layout, mode, panels } = useWorkspace();
  const self = panels.filter((p) => p.id === id);
  if (mode === "pair") return self;
  const ids = inDock(
    layout,
    layout.dock[id],
    panels.map((p) => p.id),
  );
  return ids.includes(id) ? panels.filter((p) => ids.includes(p.id)) : self;
}
