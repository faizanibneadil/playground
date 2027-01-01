import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange,
  closePanel,
  DEFAULT_LAYOUT,
  dockOf,
  inDock,
  movePanel,
  openPanel,
  PANEL_IDS,
  PRESETS,
  programLayout,
  sanitizeLayout,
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
      const docks = new Set(open.map((id) => dockOf(DEFAULT_LAYOUT, id, mode)));
      assert.equal(Object.keys(areas).length, docks.size);
    }
  }
});

test("moving a panel opens it in front of its new dock", () => {
  const l = movePanel(DEFAULT_LAYOUT, "console", "right");
  assert.equal(arrange(l, "columns", PANEL_IDS).areas.console, "1 / 5 / 6 / auto");
  assert.equal(arrange(l, "columns", PANEL_IDS).areas.output, undefined);
  const closed = closePanel(l, "console", "columns");
  assert.equal(arrange(closed, "columns", PANEL_IDS).areas.output, "1 / 5 / 6 / auto");
});

test("main and right split on their own, terminal and console underneath", () => {
  const at = (mainBelow, rightBelow) =>
    arrange(
      { ...DEFAULT_LAYOUT, size: { ...DEFAULT_LAYOUT.size, mainBelow, rightBelow } },
      "columns",
      PANEL_IDS,
    ).areas;
  assert.deepEqual(
    [at(0.3, 0.3).terminal, at(0.3, 0.3).console],
    ["3 / 3 / 6 / auto", "3 / 5 / 6 / auto"],
  );
  assert.deepEqual(
    [at(0.5, 0.3).terminal, at(0.5, 0.3).console, at(0.5, 0.3).output],
    ["3 / 3 / 6 / auto", "5 / 5 / 6 / auto", "1 / 5 / 4 / auto"],
  );
});

test("a panel moved to another one's dock joins it as a tab", () => {
  const l = movePanel(DEFAULT_LAYOUT, "terminal", DEFAULT_LAYOUT.dock.console);
  assert.deepEqual(inDock(l, "rightBelow", PANEL_IDS, "columns"), [
    "console",
    "terminal",
  ]);
  assert.equal(arrange(l, "columns", PANEL_IDS).areas.editor, "1 / 3 / 6 / auto");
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
  assert.equal(l.dock.ai, "right");
});

test("programs: the terminal stands in for the preview", () => {
  const program = (layout) => programLayout({ ...DEFAULT_LAYOUT, ...layout });
  const l = program({});
  assert.equal(l.dock.terminal, "mainBelow");
  assert.deepEqual(l.pair, ["editor", "terminal"]);
  for (const { id, layout } of PRESETS)
    assert.equal(program(layout).open.includes("terminal"), id !== "focus", id);
  const first = program(PRESETS.find((p) => p.id === "preview").layout);
  assert.equal(first.dock.terminal, "main");
  assert.deepEqual(programLayout(first), first);
});
