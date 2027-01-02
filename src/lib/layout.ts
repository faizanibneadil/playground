/**
 * Where every panel sits. The workspace is always exactly one screen: a CSS
 * grid of docks whose tracks are shares of the screen, so it fits any width and
 * never scrolls sideways.
 *
 *   left | main | right | aux
 *        | bottom       |
 *
 * As in VS Code: left is the side bar (one view at a time, chosen in the
 * activity bar), main and right the editor groups, bottom the panel, aux the
 * secondary side bar. Panels sharing another dock become tabs. `arrange` turns a layout into grid
 * tracks; panels are placed by grid-area only, so moving one never remounts
 * it (the preview, the editor and a running program keep their state).
 */

export type PanelId =
  | "files"
  | "editor"
  | "output"
  | "terminal"
  | "console"
  | "ai"
  | "theory";

export type DockId = "left" | "main" | "right" | "bottom" | "aux";

/** columns: docks side by side. stacked: portrait tablets, editor over
 * preview. pair: phones, at most two panels. */
export type LayoutMode = "columns" | "stacked" | "pair";

export type SizeKey = "left" | "right" | "stack" | "bottom" | "aux" | "pair";

export interface Layout {
  dock: Record<PanelId, DockId>;
  open: PanelId[];
  /** The visible tab of a dock; the first open panel when missing. */
  front: Partial<Record<DockId, PanelId>>;
  /** Shares (0 to 1) of the workspace; right and stack: of what the side bars
   * and the bottom panel leave. */
  size: Record<SizeKey, number>;
  /** Phones: the one or two panels on screen, in order. */
  pair: PanelId[];
}

export const PANEL_IDS: PanelId[] = [
  "files",
  "editor",
  "output",
  "terminal",
  "console",
  "ai",
  "theory",
];
export const DOCK_IDS: DockId[] = ["left", "main", "right", "bottom", "aux"];

export const DEFAULT_LAYOUT: Layout = {
  dock: {
    files: "left",
    theory: "left",
    editor: "main",
    output: "right",
    terminal: "bottom",
    console: "bottom",
    ai: "aux",
  },
  // Without the Agent, so that the editor and the preview both stay wide.
  open: ["files", "editor", "output", "terminal", "console"],
  front: {},
  size: { left: 0.2, right: 0.5, stack: 0.45, bottom: 0.3, aux: 0.22, pair: 0.45 },
  pair: ["editor", "output"],
};

/** One-click arrangements. Each replaces docks and open panels, not sizes. */
export const PRESETS: { id: string; name: string; layout: Partial<Layout> }[] = [
  { id: "standard", name: "Standard", layout: {} },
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
      size: { ...DEFAULT_LAYOUT.size, left: 0.34 },
    },
  },
  {
    id: "preview",
    name: "Preview first",
    layout: {
      open: ["editor", "output", "terminal", "console"],
      dock: { ...DEFAULT_LAYOUT.dock, output: "main", editor: "right" },
    },
  },
  {
    id: "agent",
    name: "Code with Agent",
    layout: { open: ["editor", "output", "ai"] },
  },
  {
    id: "everything",
    name: "Everything",
    layout: { open: [...DEFAULT_LAYOUT.open, "ai"] },
  },
  { id: "focus", name: "Editor only", layout: { open: ["editor"] } },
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
  // The side bar has room for one view.
  let inSideBar = 0;
  const open = list(r.open, d.open).filter(
    (id) => dock[id] !== "left" || inSideBar++ === 0,
  );
  return {
    dock,
    size,
    front,
    open,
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
  const dock = layout.dock[id];
  // The side bar shows one view: a new one takes the place of the last.
  const others = layout.open.filter(
    (p) => p !== id && !(dock === "left" && layout.dock[p] === "left"),
  );
  return {
    ...layout,
    open: [...others, id],
    front: { ...layout.front, [dock]: id },
  };
}

export function closePanel(layout: Layout, id: PanelId, mode: LayoutMode): Layout {
  return mode === "pair"
    ? { ...layout, pair: layout.pair.filter((p) => p !== id) }
    : { ...layout, open: layout.open.filter((p) => p !== id) };
}

/** Hides a whole dock, or brings its panels back with the last one in front. */
export function toggleDock(layout: Layout, dock: DockId, available: PanelId[]): Layout {
  const members = available.filter((id) => layout.dock[id] === dock);
  if (inDock(layout, dock, available).length)
    return { ...layout, open: layout.open.filter((id) => layout.dock[id] !== dock) };
  const last = layout.front[dock];
  const front = last && members.includes(last) ? last : members[0];
  if (!front) return layout;
  const all = { ...layout, open: [...layout.open, ...members] };
  return openPanel(all, front, "columns");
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
  /** The tracks its share is of (slice indexes); all of them when missing. */
  tracks?: [number, number];
}

export interface Arrangement {
  columns: string;
  rows: string;
  /** grid-area of each visible panel. */
  areas: Partial<Record<PanelId, string>>;
  dividers: Divider[];
}

/** Smallest track in px, and the largest share one may take. */
export const MIN_PX: Record<SizeKey, number> = {
  left: 170,
  right: 180,
  stack: 110,
  bottom: 96,
  aux: 170,
  pair: 90,
};
export const MAX_SHARE: Record<SizeKey, number> = {
  left: 0.4,
  right: 0.8,
  stack: 0.75,
  bottom: 0.75,
  aux: 0.4,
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
  const percent = (n: number) => +(n * 100).toFixed(2);
  /** A dock's track; `beside` are tracks its share doesn't count. */
  const share = (key: SizeKey, beside: string[] = []): string => {
    const of = (n: number) =>
      beside.length
        ? `calc((100% - ${beside.join(" - ")}) * ${+n.toFixed(4)})`
        : `${percent(n)}%`;
    return `clamp(min(calc(${MIN_PX[key]}px * var(--map-scale, 1)), ${of(0.45)}), ${of(layout.size[key])}, ${of(MAX_SHARE[key])})`;
  };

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

  const areas: Arrangement["areas"] = {};
  const dividers: Divider[] = [];
  const stacked = mode === "stacked";
  // Columns: left | main | right | aux. Portrait tablets have right under main.
  const auxColumn = stacked ? 5 : 7;
  const place: Record<DockId, string> = {
    left: "1 / 1 / -1 / auto",
    main: "1 / 3",
    right: stacked ? "3 / 3" : "1 / 5",
    bottom: stacked ? "5 / 3" : "3 / 3 / auto / 6",
    aux: `1 / ${auxColumn} / -1 / auto`,
  };
  const on = {} as Record<DockId, boolean>;
  for (const dock of DOCK_IDS) {
    const id = frontOf(layout, dock, available);
    on[dock] = !!id;
    if (id) areas[id] = place[dock];
  }
  const { left, main, right, bottom, aux } = on;
  const upper = main || right;
  const body = upper || bottom;

  /** Two docks along one axis; an empty one gives up its track. */
  const pairOf = (a: boolean, b: boolean, size: string) =>
    b
      ? a
        ? `${REST} ${GAP} ${size}`
        : `${NONE} ${NONE} ${REST}`
      : `${a ? REST : NONE} ${NONE} ${NONE}`;

  const sides = [left && share("left"), aux && share("aux")].filter((s) => s !== false);
  const leftTracks = left
    ? body || aux
      ? `${share("left")} ${GAP}`
      : `${REST} ${NONE}`
    : `${NONE} ${NONE}`;
  const auxTracks = aux
    ? body
      ? `${GAP} ${share("aux")}`
      : `${NONE} ${REST}`
    : `${NONE} ${NONE}`;
  const bodyColumns = stacked
    ? body
      ? REST
      : NONE
    : pairOf(main || (bottom && !right), right, share("right", sides));
  const under = bottom ? [share("bottom")] : [];
  const upperRows = stacked ? pairOf(main, right, share("stack", under)) : REST;
  const rows = !bottom
    ? upper || !stacked
      ? `${upperRows} ${NONE} ${NONE}`
      : REST
    : upper
      ? `${upperRows} ${GAP} ${share("bottom")}`
      : `${stacked ? `${NONE} ${NONE} ` : ""}${NONE} ${NONE} ${REST}`;

  if (left && (body || aux))
    dividers.push({ key: "left", axis: "x", sign: 1, area: "1 / 2 / -1 / auto" });
  if (aux && body)
    dividers.push({
      key: "aux",
      axis: "x",
      sign: -1,
      area: `1 / ${auxColumn - 1} / -1 / auto`,
    });
  if (main && right)
    dividers.push(
      stacked
        ? { key: "stack", axis: "y", sign: -1, area: "2 / 3", tracks: [0, 3] }
        : { key: "right", axis: "x", sign: -1, area: "1 / 4", tracks: [2, 5] },
    );
  if (upper && bottom)
    dividers.push({
      key: "bottom",
      axis: "y",
      sign: -1,
      area: stacked ? "4 / 3" : "2 / 3 / auto / 6",
    });
  return { columns: `${leftTracks} ${bodyColumns} ${auxTracks}`, rows, areas, dividers };
}
