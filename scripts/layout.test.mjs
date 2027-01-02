import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange,
  closePanel,
  DEFAULT_LAYOUT,
  inDock,
  movePanel,
  openPanel,
  PANEL_IDS,
  PRESETS,
  programLayout,
  sanitizeLayout,
  toggleDock,
} from "../src/lib/layout.ts";

const show = (open, extra = {}) => ({ ...DEFAULT_LAYOUT, open, ...extra });

test("every combination of open panels fills the screen", () => {
  for (const mode of ["columns", "stacked"]) {
    for (let bits = 1; bits < 2 ** PANEL_IDS.length; bits++) {
      const open = PANEL_IDS.filter((_, i) => bits & (2 ** i));
      const { columns, rows, areas } = arrange(show(open), mode, PANEL_IDS);
      // One track per axis takes the rest, so nothing overflows or is left empty.
      assert.equal(columns.split("1fr").length, 2, `${mode} ${open} cols ${columns}`);
      assert.equal(rows.split("1fr").length, 2, `${mode} ${open} rows ${rows}`);
      const docks = new Set(open.map((id) => DEFAULT_LAYOUT.dock[id]));
      assert.equal(Object.keys(areas).length, docks.size);
    }
  }
});

test("moving a panel opens it in front of its new dock", () => {
  const l = movePanel(DEFAULT_LAYOUT, "console", "right");
  assert.equal(arrange(l, "columns", PANEL_IDS).areas.console, "1 / 5");
  assert.equal(arrange(l, "columns", PANEL_IDS).areas.output, undefined);
  assert.deepEqual(inDock(l, "right", PANEL_IDS), ["output", "console"]);
  const closed = closePanel(l, "console", "columns");
  assert.equal(arrange(closed, "columns", PANEL_IDS).areas.output, "1 / 5");
});

test("the side bar shows one view at a time", () => {
  const theory = openPanel(DEFAULT_LAYOUT, "theory", "columns");
  assert.deepEqual(inDock(theory, "left", PANEL_IDS), ["theory"]);
  const agent = movePanel(theory, "ai", "left");
  assert.deepEqual(inDock(agent, "left", PANEL_IDS), ["ai"]);
  // Hidden and shown again, it is still on the same view.
  const hidden = toggleDock(agent, "left", PANEL_IDS);
  assert.deepEqual(inDock(hidden, "left", PANEL_IDS), []);
  assert.deepEqual(inDock(toggleDock(hidden, "left", PANEL_IDS), "left", PANEL_IDS), [
    "ai",
  ]);
  const both = sanitizeLayout({ open: ["theory", "files", "editor"] });
  assert.deepEqual(both.open, ["theory", "editor"]);
});

test("the bottom panel comes back with all its titles, the last one open", () => {
  const l = openPanel(DEFAULT_LAYOUT, "console", "columns");
  const back = toggleDock(toggleDock(l, "bottom", PANEL_IDS), "bottom", PANEL_IDS);
  assert.deepEqual(inDock(back, "bottom", PANEL_IDS), ["terminal", "console"]);
  assert.equal(arrange(back, "columns", PANEL_IDS).areas.console, "3 / 3 / auto / 6");
  // Nothing lives there any more: nothing to show.
  const empty = movePanel(DEFAULT_LAYOUT, "ai", "right");
  assert.equal(toggleDock(empty, "aux", PANEL_IDS), empty);
});

test("the editors share what the side bars leave", () => {
  const l = openPanel(DEFAULT_LAYOUT, "ai", "columns");
  const { columns, dividers } = arrange(l, "columns", PANEL_IDS);
  assert.match(columns, /\(100% - clamp\(.*20%.*\) - clamp\(.*22%.*\)\) \* 0\.5/);
  assert.deepEqual(dividers.find((d) => d.key === "right").tracks, [2, 5]);
});

test("phones show at most two panels and keep the editor on top", () => {
  let l = openPanel(DEFAULT_LAYOUT, "files", "pair");
  assert.deepEqual(l.pair, ["editor", "files"]);
  l = closePanel(l, "editor", "pair");
  l = openPanel(l, "console", "pair");
  assert.deepEqual(l.pair, ["files", "console"]);
  l = openPanel(l, "editor", "pair");
  assert.deepEqual(l.pair, ["editor", "console"]);
});

test("a broken stored layout falls back to defaults", () => {
  assert.deepEqual(sanitizeLayout("nope"), DEFAULT_LAYOUT);
  const l = sanitizeLayout({
    open: ["x", "ai", "ai"],
    size: { left: 9 },
    dock: { ai: "sky" },
  });
  assert.deepEqual(l.open, ["ai"]);
  assert.equal(l.size.left, DEFAULT_LAYOUT.size.left);
  assert.equal(l.dock.ai, "aux");
});

test("programs: the terminal stands in for the preview", () => {
  const program = (layout) => programLayout({ ...DEFAULT_LAYOUT, ...layout });
  const l = program({});
  assert.equal(l.dock.terminal, "bottom");
  assert.deepEqual(l.pair, ["editor", "terminal"]);
  for (const { id, layout } of PRESETS)
    assert.equal(program(layout).open.includes("terminal"), id !== "focus", id);
  const first = program(PRESETS.find((p) => p.id === "preview").layout);
  assert.equal(first.dock.terminal, "main");
  assert.deepEqual(programLayout(first), first);
});
