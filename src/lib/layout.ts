/**
 * Where every panel sits. The workspace is always exactly one screen: a CSS
 * grid of docks whose tracks are shares of the screen, so it fits any width and
 * never scrolls sideways.
 *
 *   left | main      | right
 *        | mainBelow | rightBelow
 *        | bottom (under both)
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

export type DockId = "left" | "main" | "right" | "mainBelow" | "rightBelow" | "bottom";

/** columns: docks side by side. stacked: portrait tablets, editor over
 * preview. pair: phones, at most two panels. */
export type LayoutMode = "columns" | "stacked" | "pair";

export type SizeKey =
  | "left"
  | "right"
  | "mainBelow"
  | "rightBelow"
  | "stack"
  | "bottom"
  | "pair";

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
export const DOCK_IDS: DockId[] = [
  "left",
  "main",
  "right",
  "mainBelow",
  "rightBelow",
  "bottom",
];

export const DEFAULT_LAYOUT: Layout = {
  dock: {
    files: "left",
    editor: "main",
    output: "right",
    console: "rightBelow",
    terminal: "mainBelow",
    ai: "right",
    theory: "right",
  },
  open: PANEL_IDS,
  front: {},
  size: {
    left: 0.16,
    right: 0.4,
    mainBelow: 0.28,
    rightBelow: 0.28,
    stack: 0.42,
    bottom: 0.28,
    pair: 0.45,
  },
  pair: ["editor", "output"],
};

/** One-click arrangements. Each replaces docks and open panels, not sizes. */
export const PRESETS: { id: string; name: string; layout: Partial<Layout> }[] = [
  { id: "all", name: "Everything", layout: {} },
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
    id: "lesson",
    name: "Lesson",
    layout: {
      open: ["theory", "editor", "output"],
      dock: { ...DEFAULT_LAYOUT.dock, theory: "left" },
      size: { ...DEFAULT_LAYOUT.size, left: 0.3, right: 0.33 },
    },
  },
  { id: "focus", name: "Editor only", layout: { open: ["editor"] } },
  {
    id: "wide",
    name: "Wide console",
    layout: {
      open: ["files", "editor", "output", "console", "terminal"],
      dock: { ...DEFAULT_LAYOUT.dock, console: "bottom", terminal: "bottom" },
    },
  },
  {
    id: "preview",
    name: "Preview first",
    layout: {
      open: ["editor", "output", "console", "terminal"],
      dock: {
        ...DEFAULT_LAYOUT.dock,
        output: "main",
        console: "mainBelow",
        editor: "right",
        terminal: "rightBelow",
      },
      size: { ...DEFAULT_LAYOUT.size, right: 0.5 },
    },
  },
  {
    id: "agent",
    name: "Code with Agent",
    layout: {
      open: ["files", "editor", "output", "ai"],
      dock: { ...DEFAULT_LAYOUT.dock, output: "mainBelow" },
      size: { ...DEFAULT_LAYOUT.size, right: 0.3, mainBelow: 0.45 },
    },
  },
];

/** A layout for programs, which have no preview or console: the terminal takes
 * the preview's place, unless it already has one of its own. */
export function programLayout(layout: Layout): Layout {
  const { open, dock, pair } = layout;
  const standIn =
    open.includes("output") && (!open.includes("terminal") || dock.output === "main");
  return {
    ...layout,
    open: standIn ? [...new Set<PanelId>([...open, "terminal"])] : open,
    dock: standIn ? { ...dock, terminal: dock.output } : dock,
    pair: [
      ...new Set(
        pair.map((id) => (id === "output" || id === "console" ? "terminal" : id)),
      ),
    ],
  };
}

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

/** The dock a panel shows in. Portrait tablets have no room for a second row
 * per column, so what sits below main or right shares the bottom there. */
export function dockOf(layout: Layout, id: PanelId, mode: LayoutMode): DockId {
  const dock = layout.dock[id];
  return mode === "stacked" && (dock === "mainBelow" || dock === "rightBelow")
    ? "bottom"
    : dock;
}

export const inDock = (
  layout: Layout,
  dock: DockId,
  available: PanelId[],
  mode: LayoutMode,
) =>
  available.filter((id) => layout.open.includes(id) && dockOf(layout, id, mode) === dock);

export function frontOf(
  layout: Layout,
  dock: DockId,
  available: PanelId[],
  mode: LayoutMode,
) {
  const panels = inDock(layout, dock, available, mode);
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
    front: { ...layout.front, [dockOf(layout, id, mode)]: id },
  };
}

export function closePanel(layout: Layout, id: PanelId, mode: LayoutMode): Layout {
  return mode === "pair"
    ? { ...layout, pair: layout.pair.filter((p) => p !== id) }
    : { ...layout, open: layout.open.filter((p) => p !== id) };
}

export function movePanel(
  layout: Layout,
  id: PanelId,
  dock: DockId,
  mode: LayoutMode = "columns",
): Layout {
  return openPanel({ ...layout, dock: { ...layout.dock, [id]: dock } }, id, mode);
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
  mainBelow: 96,
  rightBelow: 96,
  stack: 110,
  bottom: 96,
  pair: 90,
};
export const MAX_SHARE: Record<SizeKey, number> = {
  left: 0.4,
  right: 0.72,
  mainBelow: 0.75,
  rightBelow: 0.75,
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
  const own = (key: SizeKey) =>
    `clamp(min(calc(${MIN_PX[key]}px * var(--map-scale, 1)), 45%), ${+(layout.size[key] * 100).toFixed(2)}%, ${MAX_SHARE[key] * 100}%)`;

  /** With another sized track on the axis, leaves room for a panel between them. */
  const share = (key: SizeKey, beside?: SizeKey | false) =>
    beside
      ? `min(${own(key)}, calc(100% - ${own(beside)} - ${MIN_PX[beside]}px * var(--map-scale, 1)))`
      : own(key);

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

  const front = Object.fromEntries(
    DOCK_IDS.map((dock) => [dock, frontOf(layout, dock, available, mode)]),
  ) as Record<DockId, PanelId | undefined>;
  const { left, main, right, mainBelow, rightBelow, bottom } = front;
  const dividers: Divider[] = [];
  const docks: Arrangement["docks"] = { left: "1 / 1 / -1 / auto" };
  const mainSide = !!(main || mainBelow);
  const rightSide = !!(right || rightBelow);
  const upper = mainSide || rightSide;
  const body = upper || !!bottom;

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
  if (left && body)
    dividers.push({ key: "left", axis: "x", sign: 1, area: "1 / 2 / -1 / auto" });

  /** Main and right, along the axis they share. */
  const sideTracks = (key: SizeKey, beside: SizeKey | false) =>
    mainSide
      ? rightSide
        ? `${REST} ${GAP} ${share(key, beside)}`
        : `${REST} ${NONE} ${NONE}`
      : rightSide
        ? `${NONE} ${NONE} ${REST}`
        : `${NONE} ${NONE} ${NONE}`;

  let columns: string;
  let rows: string;
  if (mode === "stacked") {
    columns = `${leftTracks} ${body ? REST : NONE}`;
    rows =
      left && !body
        ? REST
        : `${sideTracks("stack", !!bottom && "bottom")} ${bottomTracks}`;
    docks.main = "1 / 3";
    docks.right = "3 / 3";
    docks.bottom = "5 / 3";
    if (main && right)
      dividers.push({ key: "stack", axis: "y", sign: -1, area: "2 / 3" });
    if (upper && bottom)
      dividers.push({ key: "bottom", axis: "y", sign: -1, area: "4 / 3" });
  } else {
    columns = `${leftTracks} ${!upper && bottom ? `${REST} ${NONE} ${NONE}` : sideTracks("right", !!left && "left")}`;
    if (mainSide && rightSide)
      dividers.push({ key: "right", axis: "x", sign: -1, area: "1 / 4 / 6 / auto" });

    // Main and right split into two rows each on its own, so the five upper
    // tracks hold both cuts: the taller lower half starts at the first one.
    const cuts: { key: "mainBelow" | "rightBelow"; column: number }[] = [];
    if (main && mainBelow) cuts.push({ key: "mainBelow", column: 3 });
    if (right && rightBelow) cuts.push({ key: "rightBelow", column: 5 });
    cuts.sort((a, b) => layout.size[b.key] - layout.size[a.key]);
    const [tall, short] = cuts;
    const level = short && layout.size[tall.key] === layout.size[short.key];
    const beside = !!bottom && "bottom";
    docks.main = "1 / 3 / 6 / auto";
    docks.mainBelow = docks.main;
    docks.right = "1 / 5 / 6 / auto";
    docks.rightBelow = docks.right;
    docks.bottom = "7 / 3 / auto / 6";
    cuts.forEach(({ key, column }, i) => {
      const line = i === 0 || level ? 2 : 4;
      docks[key === "mainBelow" ? "main" : "right"] = `1 / ${column} / ${line} / auto`;
      docks[key] = `${line + 1} / ${column} / 6 / auto`;
      dividers.push({ key, axis: "y", sign: -1, area: `${line} / ${column}` });
    });
    const upperTracks = !upper
      ? bottom
        ? `${NONE} ${NONE} ${NONE} ${NONE} ${NONE}`
        : `${REST} ${NONE} ${NONE} ${NONE} ${NONE}`
      : !tall
        ? `${REST} ${NONE} ${NONE} ${NONE} ${NONE}`
        : !short || level
          ? `${REST} ${GAP} ${share(tall.key, beside)} ${NONE} ${NONE}`
          : `${REST} ${GAP} max(0px, calc(${share(tall.key, beside)} - ${share(short.key, beside)} - ${GAP})) ${GAP} ${share(short.key, beside)}`;
    rows = `${upperTracks} ${bottomTracks}`;
    if (upper && bottom)
      dividers.push({ key: "bottom", axis: "y", sign: -1, area: "6 / 3 / auto / 6" });
  }

  const areas: Arrangement["areas"] = {};
  for (const dock of DOCK_IDS) {
    const id = front[dock];
    if (id) areas[id] = docks[dock];
  }
  return { columns, rows, areas, docks, dividers };
}
