/**
 * Where every panel sits. The workspace is always exactly one screen: a CSS
 * grid of docks, as in VS Code, the same at every width.
 *
 *   left | main | right | aux
 *        | bottom       |
 *
 * left is the side bar (one view at a time, chosen in the activity bar), main
 * and right the editor groups, bottom the panel, aux the secondary side bar.
 * Panels sharing another dock become tabs. `arrange` turns a layout into grid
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

/** The docks that have a size of their own; main gets the rest. */
export type SizeKey = Exclude<DockId, "main">;

export interface Layout {
  dock: Record<PanelId, DockId>;
  open: PanelId[];
  /** The visible tab of a dock; the first open panel when missing. */
  front: Partial<Record<DockId, PanelId>>;
  /** px; right is the second editor group's share (0 to 1) of both. */
  size: Record<SizeKey, number>;
}

/** A change to a layout: what it leaves out is the default, or for a size what it was. */
export type LayoutChange = Partial<Omit<Layout, "size">> & {
  size?: Partial<Layout["size"]>;
};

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
    output: "aux",
    terminal: "bottom",
    console: "bottom",
    ai: "aux",
  },
  open: ["files", "editor", "output", "terminal", "console", "ai"],
  front: {},
  size: { left: 300, right: 0.5, bottom: 292, aux: 300 },
};

/** Smallest sizes in px. Less room than that is shared out in proportion. */
export const MIN_PX = { left: 170, aux: 170, bottom: 77, group: 170, upper: 70 };

/** How the workspace looks on the first visit. Side bars start closed where they
 * would leave the editor no room. */
export function firstLayout(web: boolean, width: number, height: number): Layout {
  const between = (min: number, n: number, max: number) =>
    Math.round(Math.min(max, Math.max(min, n)));
  const layout: Layout = {
    ...DEFAULT_LAYOUT,
    size: {
      ...DEFAULT_LAYOUT.size,
      left: between(MIN_PX.left, width / 4, 300),
      bottom: between(MIN_PX.bottom, height / 3, 292),
      // The preview needs more room than the Agent alone.
      aux: between(MIN_PX.aux, width * (web ? 0.36 : 0.25), web ? width : 300),
    },
  };
  if (width < 768) layout.open = ["editor", "terminal", "console"];
  return web ? layout : programLayout(layout);
}

/** One-click arrangements. */
export const PRESETS: { id: string; name: string; layout: LayoutChange }[] = [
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
      size: { bottom: 400 },
    },
  },
  {
    id: "lesson",
    name: "Lesson",
    layout: { open: ["theory", "editor", "output"], size: { left: 440 } },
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
    layout: { open: ["editor", "output", "ai"], front: { aux: "ai" } },
  },
  { id: "focus", name: "Editor only", layout: { open: ["editor"] } },
];

/** A layout for programs, which have no preview or console: the terminal takes
 * the preview's place, unless it already has one of its own. */
export function programLayout(layout: Layout): Layout {
  const { dock, front } = layout;
  const preview = layout.open.includes("output");
  // The Agent that was only a tab behind the preview doesn't stay behind alone.
  const open = layout.open.filter(
    (id) => id !== "ai" || !preview || dock.ai !== dock.output || front[dock.ai] === "ai",
  );
  if (!preview || (open.includes("terminal") && dock.output !== "main"))
    return { ...layout, open };
  return {
    ...layout,
    open: [...new Set<PanelId>([...open, "terminal"])],
    dock: { ...dock, terminal: dock.output },
  };
}

const isPanel = (v: unknown): v is PanelId => PANEL_IDS.includes(v as PanelId);

/** A layout read from storage, with anything unusable replaced by defaults. */
export function sanitizeLayout(raw: unknown): Layout {
  const d = DEFAULT_LAYOUT;
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Layout>;
  const dock = { ...d.dock };
  for (const id of PANEL_IDS) {
    const to = r.dock?.[id];
    if (to && DOCK_IDS.includes(to)) dock[id] = to;
  }
  const size = { ...d.size };
  for (const key of Object.keys(size) as SizeKey[]) {
    const n = r.size?.[key];
    if (typeof n !== "number" || !Number.isFinite(n)) continue;
    if (key === "right" ? n > 0 && n < 1 : n >= MIN_PX[key]) size[key] = n;
  }
  const front: Layout["front"] = {};
  for (const id of DOCK_IDS) if (isPanel(r.front?.[id])) front[id] = r.front[id];
  // The side bar has room for one view.
  let inSideBar = 0;
  const open = (
    Array.isArray(r.open) ? [...new Set(r.open.filter(isPanel))] : d.open
  ).filter((id) => dock[id] !== "left" || inSideBar++ === 0);
  return { dock, size, front, open };
}

export const inDock = (layout: Layout, dock: DockId, available: PanelId[]) =>
  available.filter((id) => layout.open.includes(id) && layout.dock[id] === dock);

export function frontOf(layout: Layout, dock: DockId, available: PanelId[]) {
  const panels = inDock(layout, dock, available);
  const front = layout.front[dock];
  return front && panels.includes(front) ? front : panels[0];
}

export function openPanel(layout: Layout, id: PanelId): Layout {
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

export function closePanel(layout: Layout, id: PanelId): Layout {
  return { ...layout, open: layout.open.filter((p) => p !== id) };
}

/** Hides a whole dock, or brings its panels back with the last one in front. */
export function toggleDock(layout: Layout, dock: DockId, available: PanelId[]): Layout {
  const members = available.filter((id) => layout.dock[id] === dock);
  if (inDock(layout, dock, available).length)
    return { ...layout, open: layout.open.filter((id) => layout.dock[id] !== dock) };
  const last = layout.front[dock];
  const front = last && members.includes(last) ? last : members[0];
  if (!front) return layout;
  return openPanel({ ...layout, open: [...layout.open, ...members] }, front);
}

export function movePanel(layout: Layout, id: PanelId, dock: DockId): Layout {
  return openPanel({ ...layout, dock: { ...layout.dock, [id]: dock } }, id);
}

/** A draggable divider: which size it changes, along which axis, and whether
 * dragging right/down makes that bigger (1) or smaller (-1). */
export interface Divider {
  key: SizeKey;
  axis: "x" | "y";
  sign: 1 | -1;
  area: string;
  /** The tracks that give way to it, and the px they keep. */
  rest: number[];
  restMin: number;
}

/** Each dock's own grid track, counted from 0 along its axis. */
export const TRACK: Record<SizeKey, number> = { left: 0, right: 4, aux: 6, bottom: 2 };

export interface Arrangement {
  columns: string;
  rows: string;
  /** grid-area of each visible panel. */
  areas: Partial<Record<PanelId, string>>;
  dividers: Divider[];
}

const GAP = "var(--gutter)";
const NONE = "0px";
const REST = "minmax(0, 1fr)";

const PLACE: Record<DockId, string> = {
  left: "1 / 1 / -1 / auto",
  main: "1 / 3",
  right: "1 / 5",
  bottom: "3 / 3 / auto / 6",
  aux: "1 / 7 / -1 / auto",
};

export function arrange(layout: Layout, available: PanelId[]): Arrangement {
  const { size } = layout;
  const areas: Arrangement["areas"] = {};
  const on = {} as Record<DockId, boolean>;
  for (const dock of DOCK_IDS) {
    const id = frontOf(layout, dock, available);
    on[dock] = !!id;
    if (id) areas[id] = PLACE[dock];
  }
  const { left, main, right, bottom, aux } = on;
  const upper = main || right;
  const body = upper || bottom;

  /** A dock's track: its px, or its share when they don't fit beside the rest. */
  const track = (key: "left" | "aux" | "bottom", sum: number) =>
    `min(calc(${size[key]}px * var(--scale-${key === "bottom" ? "y" : "x"}, 1)), ${+((size[key] / sum) * 100).toFixed(2)}%)`;

  // Without a body the last side bar takes the rest.
  const leftSized = left && (body || aux);
  const auxSized = aux && body;
  const restMin = MIN_PX.group * (main && right ? 2 : 1);
  const width = (leftSized ? size.left : 0) + (auxSized ? size.aux : 0) + restMin;

  const share = +(size.right * 100).toFixed(2);
  const bodyColumns = !body
    ? [NONE, NONE, NONE]
    : main && right
      ? [`minmax(0, ${100 - share}fr)`, "1px", `minmax(0, ${share}fr)`]
      : right
        ? [NONE, NONE, REST]
        : [REST, NONE, NONE];
  const columns = [
    leftSized ? track("left", width) : left ? REST : NONE,
    leftSized ? GAP : NONE,
    ...bodyColumns,
    auxSized ? GAP : NONE,
    auxSized ? track("aux", width) : aux ? REST : NONE,
  ];
  const rows = !bottom
    ? [REST, NONE, NONE]
    : upper
      ? [REST, GAP, track("bottom", size.bottom + MIN_PX.upper)]
      : [NONE, NONE, REST];

  const dividers: Divider[] = [];
  if (leftSized)
    dividers.push({
      key: "left",
      axis: "x",
      sign: 1,
      area: "1 / 2 / -1 / auto",
      rest: body ? [2, 4] : [6],
      restMin,
    });
  if (auxSized)
    dividers.push({
      key: "aux",
      axis: "x",
      sign: -1,
      area: "1 / 6 / -1 / auto",
      rest: [2, 4],
      restMin,
    });
  if (main && right)
    dividers.push({
      key: "right",
      axis: "x",
      sign: -1,
      area: "1 / 4",
      rest: [2],
      restMin: MIN_PX.group,
    });
  if (upper && bottom)
    dividers.push({
      key: "bottom",
      axis: "y",
      sign: -1,
      area: "2 / 3 / auto / 6",
      rest: [0],
      restMin: MIN_PX.upper,
    });
  return { columns: columns.join(" "), rows: rows.join(" "), areas, dividers };
}
