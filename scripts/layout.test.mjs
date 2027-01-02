import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange,
  closePanel,
  DEFAULT_LAYOUT,
  firstLayout,
  frontOf,
  inDock,
  movePanel,
  openPanel,
  PANEL_IDS,
  PRESETS,
  programLayout,
  sanitizeLayout,
  TRACK,
  toggleDock,
} from "../src/lib/layout.ts";
import { sanitizeProjectNameInput } from "../src/lib/slugify.ts";

/** The px a list of tracks gets in `total` px, worked out as the browser does. */
function solve(tracks, total) {
  const parts = tracks.match(/min\(calc\(.*?\)\), [\d.]+%\)|minmax\(.*?fr\)|\S+/g);
  const px = parts.map((t) => {
    if (t === "var(--gutter)") return 4;
    const [size, share] = t.match(/calc\((\d+)px.*, ([\d.]+)%/)?.slice(1) ?? [];
    return size
      ? Math.min(+size, (total * share) / 100)
      : t.includes("fr")
        ? 0
        : +t.slice(0, -2);
  });
  const fr = parts.map((t) => +(t.match(/([\d.]+)fr/)?.[1] ?? 0));
  const left = total - px.reduce((a, b) => a + b, 0);
  const sum = fr.reduce((a, b) => a + b, 0);
  return px.map((n, i) => n + (sum ? (left * fr[i]) / sum : 0));
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.5, `${a} is not ${b}`);

test("every combination of open panels fills the screen at every width", () => {
  const layouts = [
    DEFAULT_LAYOUT,
    { ...DEFAULT_LAYOUT, ...PRESETS.find((p) => p.id === "preview").layout },
  ];
  for (const base of layouts)
    for (let bits = 1; bits < 2 ** PANEL_IDS.length; bits++) {
      const open = PANEL_IDS.filter((_, i) => bits & (2 ** i));
      const { columns, rows, areas } = arrange(
        { ...DEFAULT_LAYOUT, ...base, open },
        PANEL_IDS,
      );
      for (const width of [300, 1392]) {
        const px = solve(columns, width);
        assert.equal(px.length, 7, columns);
        near(
          px.reduce((a, b) => a + b, 0),
          width,
        );
        assert.ok(
          px.every((n) => n >= 0),
          `${open} ${px}`,
        );
        // Nothing open is squeezed away.
        for (const area of Object.values(areas)) {
          const [, from, , to] = area.split(" / ");
          const end = Number(to) || Number(from) + 1;
          assert.ok(
            px.slice(from - 1, end - 1).some((n) => n > 40),
            `${open} ${columns}`,
          );
        }
      }
      near(
        solve(rows, 600).reduce((a, b) => a + b, 0),
        600,
      );
      assert.equal(
        Object.keys(areas).length,
        new Set(open.map((id) => base.dock[id])).size,
      );
    }
});

test("sizes are px while there is room, and shrink in proportion when there is not", () => {
  const { columns, rows } = arrange(DEFAULT_LAYOUT, PANEL_IDS);
  const wide = solve(columns, 1392);
  assert.equal(wide[TRACK.left], 300);
  assert.equal(wide[TRACK.aux], 300);
  const narrow = solve(columns, 385);
  near(narrow[TRACK.left], 150);
  near(narrow[TRACK.aux], 150);
  near(solve(rows, 181)[TRACK.bottom], 146);
});

test("moving a panel opens it in front of its new dock", () => {
  const l = movePanel(DEFAULT_LAYOUT, "console", "aux");
  assert.equal(frontOf(l, "aux", PANEL_IDS), "console");
  assert.equal(arrange(l, PANEL_IDS).areas.output, undefined);
  assert.deepEqual(inDock(l, "aux", PANEL_IDS), ["output", "console", "ai"]);
  assert.equal(frontOf(closePanel(l, "console"), "aux", PANEL_IDS), "output");
});

test("the side bar shows one view at a time", () => {
  const theory = openPanel(DEFAULT_LAYOUT, "theory");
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

test("the bottom panel comes back with all its tabs, the last one open", () => {
  const l = openPanel(DEFAULT_LAYOUT, "console");
  const back = toggleDock(toggleDock(l, "bottom", PANEL_IDS), "bottom", PANEL_IDS);
  assert.deepEqual(inDock(back, "bottom", PANEL_IDS), ["terminal", "console"]);
  assert.equal(frontOf(back, "bottom", PANEL_IDS), "console");
  // Nothing lives there any more: nothing to show.
  const empty = movePanel(movePanel(DEFAULT_LAYOUT, "ai", "left"), "output", "right");
  assert.equal(toggleDock(empty, "aux", PANEL_IDS), empty);
});

test("the first visit: sizes follow the window, small ones start with the editor", () => {
  const wide = firstLayout(true, 1440, 900);
  assert.deepEqual(wide.size, { left: 300, right: 0.5, bottom: 292, aux: 518 });
  assert.deepEqual(wide.open, DEFAULT_LAYOUT.open);
  assert.equal(frontOf(wide, "aux", PANEL_IDS), "output");
  const phone = firstLayout(true, 390, 844);
  assert.deepEqual(phone.open, ["editor", "terminal", "console"]);
  assert.deepEqual(phone.size, { left: 170, right: 0.5, bottom: 281, aux: 170 });
});

test("a broken or older stored layout falls back to defaults", () => {
  assert.deepEqual(sanitizeLayout("nope"), DEFAULT_LAYOUT);
  const l = sanitizeLayout({
    open: ["x", "ai", "ai"],
    // Once these were shares of the window.
    size: { left: 0.2, right: 3, bottom: 400, aux: null },
    dock: { ai: "sky" },
  });
  assert.deepEqual(l.open, ["ai"]);
  assert.deepEqual(l.size, { ...DEFAULT_LAYOUT.size, bottom: 400 });
  assert.equal(l.dock.ai, "aux");
});

test("programs: the terminal stands in for the preview", () => {
  const ids = PANEL_IDS.filter((id) => id !== "output" && id !== "console");
  const l = firstLayout(false, 1440, 900);
  assert.equal(l.dock.terminal, "bottom");
  // The right side bar has only the Agent left, and starts closed.
  assert.deepEqual(inDock(l, "aux", ids), []);
  assert.equal(l.size.aux, 300);
  const program = (id) =>
    programLayout({ ...DEFAULT_LAYOUT, ...PRESETS.find((p) => p.id === id).layout });
  for (const { id } of PRESETS)
    assert.equal(program(id).open.includes("terminal"), id !== "focus", id);
  assert.equal(frontOf(program("agent"), "aux", ids), "ai");
  const first = program("preview");
  assert.equal(first.dock.terminal, "main");
  assert.deepEqual(programLayout(first), first);
});

test("a project name keeps the letters of any script", () => {
  assert.equal(sanitizeProjectNameInput("My  App!"), "my-app");
  assert.equal(sanitizeProjectNameInput("اردو نام"), "اردو-نام");
  assert.equal(sanitizeProjectNameInput("हिन्दी"), "हिन्दी");
  assert.equal(sanitizeProjectNameInput("!!!"), "");
});
