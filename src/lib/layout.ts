/**
 * Where every panel sits. The workspace is always exactly one screen: a CSS
 * grid of four docks (left, main, right, bottom) whose tracks are shares of
 * the screen, so it fits any width and never scrolls sideways.
 *
 * Panels sharing a dock become tabs. `arrange` turns a layout into grid
 * tracks; panels are placed by grid-area only, so moving one never remounts
 * it (the preview, the editor and a running program keep their state).
 */

export type PanelId =
  | "files"
  | "editor"
  | "output"
  | "console"
  | "terminal"
  | "ai"
  | "theory";

export type DockId = "left" | "main" | "right" | "bottom";

/** columns: docks side by side. stacked: portrait tablets, editor over
 * preview. pair: phones, at most two panels. */
export type LayoutMode = "columns" | "stacked" | "pair";

export type SizeKey = "left" | "right" | "stack" | "bottom" | "pair";

export interface Layout {
  dock: Record<PanelId, DockId>;
  open: PanelId[];
  /** The visible tab of a dock; the first open panel when missing. */
  front: Partial<Record<DockId, PanelId>>;
  /** Shares (0 to 1) of the workspace. */
  size: Record<SizeKey, number>;
  /** Phones: the one or two panels on screen, in order. */
  pair: PanelId[];
}

export const PANEL_IDS: PanelId[] = [
  "files",
  "editor",
  "output",
  "console",
  "terminal",
  "ai",
  "theory",
];
const DOCK_IDS: DockId[] = ["left", "main", "right", "bottom"];

export const DEFAULT_LAYOUT: Layout = {
  dock: {
    files: "left",
    editor: "main",
    output: "right",
    console: "bottom",
    terminal: "bottom",
    ai: "right",
    theory: "right",
  },
  open: ["files", "editor", "output"],
  front: {},
  size: { left: 0.16, right: 0.4, stack: 0.42, bottom: 0.28, pair: 0.45 },
  pair: ["editor", "output"],
};

/** One-click arrangements. Each replaces docks and open panels, not sizes. */
export const PRESETS: { id: string; name: string; layout: Partial<Layout> }[] = [
  {
    id: "code",
    name: "Code and preview",
    layout: { open: ["files", "editor", "output"] },
  },
  {
    id: "stack",
    name: "Preview below",
    layout: {
      open: ["files", "editor", "output"],
      dock: { ...DEFAULT_LAYOUT.dock, output: "bottom" },
      size: { ...DEFAULT_LAYOUT.size, bottom: 0.45 },
    },
  },
  {
    id: "debug",
    name: "Everything",
    layout: { open: ["files", "editor", "output", "console", "terminal"] },
  },
  {
    id: "lesson",
    name: "Lesson",
    layout: {
      open: ["theory", "editor", "output"],
      dock: { ...DEFAULT_LAYOUT.dock, theory: "left" },
      size: { ...DEFAULT_LAYOUT.size, left: 0.3, right: 0.33 },
    },
  },
  { id: "focus", name: "Editor only", layout: { open: ["editor"] } },
];

const isPanel = (v: unknown): v is PanelId => PANEL_IDS.includes(v as PanelId);

/** A layout read from storage, with anything unusable replaced by defaults. */
export function sanitizeLayout(raw: unknown): Layout {
  const d = DEFAULT_LAYOUT;
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Layout>;
  const list = (v: unknown, fallback: PanelId[]) =>
    Array.isArray(v) ? [...new Set(v.filter(isPanel))] : fallback;
  const dock = { ...d.dock };
  for (const id of PANEL_IDS) {
    const to = r.dock?.[id];
    if (to && DOCK_IDS.includes(to)) dock[id] = to;
  }
  const size = { ...d.size };
  for (const key of Object.keys(size) as SizeKey[]) {
    const n = r.size?.[key];
    if (typeof n === "number" && n > 0 && n < 1) size[key] = n;
  }
  const front: Layout["front"] = {};
  for (const id of DOCK_IDS) if (isPanel(r.front?.[id])) front[id] = r.front[id];
  return {
    dock,
    size,
    front,
    open: list(r.open, d.open),
    pair: list(r.pair, d.pair).slice(0, 2),
  };
}

export const inDock = (layout: Layout, dock: DockId, available: PanelId[]) =>
  available.filter((id) => layout.open.includes(id) && layout.dock[id] === dock);

export function frontOf(layout: Layout, dock: DockId, available: PanelId[]) {
  const panels = inDock(layout, dock, available);
  const front = layout.front[dock];
  return front && panels.includes(front) ? front : panels[0];
}

export function openPanel(layout: Layout, id: PanelId, mode: LayoutMode): Layout {
  if (mode === "pair") {
    if (layout.pair.includes(id)) return layout;
    // Keep the editor (else the newest panel) beside the one being opened.
    const keep = layout.pair.includes("editor") ? "editor" : layout.pair.at(-1);
    const pair = keep ? [keep, id] : [id];
    return { ...layout, pair: id === "editor" ? pair.reverse() : pair };
  }
  return {
    ...layout,
    open: layout.open.includes(id) ? layout.open : [...layout.open, id],
    front: { ...layout.front, [layout.dock[id]]: id },
  };
}

export function closePanel(layout: Layout, id: PanelId, mode: LayoutMode): Layout {
  return mode === "pair"
    ? { ...layout, pair: layout.pair.filter((p) => p !== id) }
    : { ...layout, open: layout.open.filter((p) => p !== id) };
}

export function movePanel(layout: Layout, id: PanelId, dock: DockId): Layout {
  return openPanel({ ...layout, dock: { ...layout.dock, [id]: dock } }, id, "columns");
}

/** A draggable divider: which share it changes, along which axis, and
 * whether dragging right/down makes that share bigger (1) or smaller (-1). */
export interface Divider {
  key: SizeKey;
  axis: "x" | "y";
  sign: 1 | -1;
  area: string;
}

export interface Arrangement {
  columns: string;
  rows: string;
  /** grid-area of each visible panel. */
  areas: Partial<Record<PanelId, string>>;
  docks: Partial<Record<DockId, string>>;
  dividers: Divider[];
}

/** Smallest track in px, and the largest share one may take. */
export const MIN_PX: Record<SizeKey, number> = {
  left: 150,
  right: 220,
  stack: 110,
  bottom: 96,
  pair: 90,
};
export const MAX_SHARE: Record<SizeKey, number> = {
  left: 0.4,
  right: 0.72,
  stack: 0.75,
  bottom: 0.75,
  pair: 0.8,
};

const GAP = "var(--gutter)";
const NONE = "0px";
const REST = "minmax(0, 1fr)";

export function arrange(
  layout: Layout,
  mode: LayoutMode,
  available: PanelId[],
  /** Phones held sideways put the two panels next to each other. */
  landscape = false,
): Arrangement {
  const share = (key: SizeKey) =>
    `clamp(min(calc(${MIN_PX[key]}px * var(--map-scale, 1)), 45%), ${+(layout.size[key] * 100).toFixed(2)}%, ${MAX_SHARE[key] * 100}%)`;

  if (mode === "pair") {
    const [a, b] = layout.pair.filter((id) => available.includes(id));
    const tracks = b ? `${REST} ${GAP} ${share("pair")}` : `${REST} ${NONE} ${NONE}`;
    const areas: Arrangement["areas"] = {};
    if (a) areas[a] = "1 / 1";
    if (b) areas[b] = landscape ? "1 / 3" : "3 / 1";
    return {
      columns: landscape ? tracks : REST,
      rows: landscape ? REST : tracks,
      areas,
      docks: {},
      dividers: b
        ? [
            {
              key: "pair",
              axis: landscape ? "x" : "y",
              sign: -1,
              area: landscape ? "1 / 2" : "2 / 1",
            },
          ]
        : [],
    };
  }

  const front = {
    left: frontOf(layout, "left", available),
    main: frontOf(layout, "main", available),
    right: frontOf(layout, "right", available),
    bottom: frontOf(layout, "bottom", available),
  };
  const { left, main, right, bottom } = front;
  const upper = !!(main || right);
  const body = upper || !!bottom;
  const stacked = mode === "stacked";
  const dividers: Divider[] = [];
  const docks: Arrangement["docks"] = {};

  // The empty docks give up their track; whoever is left takes the rest.
  const leftTracks = left
    ? body
      ? `${share("left")} ${GAP}`
      : `${REST} ${NONE}`
    : `${NONE} ${NONE}`;
  const bottomTracks = bottom
    ? upper
      ? `${GAP} ${share("bottom")}`
      : `${NONE} ${REST}`
    : `${NONE} ${NONE}`;
  /** Tracks of main and right, along the axis they share. */
  const sideKey: SizeKey = stacked ? "stack" : "right";
  const pairTracks = main
    ? right
      ? `${REST} ${GAP} ${share(sideKey)}`
      : `${REST} ${NONE} ${NONE}`
    : right
      ? `${NONE} ${NONE} ${REST}`
      : `${NONE} ${NONE} ${NONE}`;

  let columns: string;
  let rows: string;
  if (stacked) {
    columns = `${leftTracks} ${body ? REST : NONE}`;
    rows = left && !body ? REST : `${pairTracks} ${bottomTracks}`;
    docks.main = "1 / 3";
    docks.right = "3 / 3";
    docks.bottom = "5 / 3";
    if (main && right)
      dividers.push({ key: "stack", axis: "y", sign: -1, area: "2 / 3" });
    if (upper && bottom)
      dividers.push({ key: "bottom", axis: "y", sign: -1, area: "4 / 3" });
  } else {
    const middle = !upper && bottom ? `${REST} ${NONE} ${NONE}` : pairTracks;
    columns = `${leftTracks} ${middle}`;
    rows = upper || !bottom ? `${REST} ${bottomTracks}` : `${NONE} ${bottomTracks}`;
    docks.main = "1 / 3";
    docks.right = "1 / 5";
    docks.bottom = "3 / 3 / auto / 6";
    if (main && right)
      dividers.push({ key: "right", axis: "x", sign: -1, area: "1 / 4" });
    if (upper && bottom)
      dividers.push({ key: "bottom", axis: "y", sign: -1, area: "2 / 3 / auto / 6" });
  }
  docks.left = "1 / 1 / -1 / auto";
  if (left && body)
    dividers.push({ key: "left", axis: "x", sign: 1, area: "1 / 2 / -1 / auto" });

  const areas: Arrangement["areas"] = {};
  for (const dock of DOCK_IDS) {
    const id = front[dock];
    if (id) areas[id] = docks[dock];
  }
  return { columns, rows, areas, docks, dividers };
}
