/**
 * VS Code's default editor font on macOS: Menlo at 12px with an 18px line
 * height. Off macOS, Menlo isn't installed — "DejaVu Mono" (self-hosted via
 * @fontsource, see layout.tsx) is the open-source font Menlo was derived
 * from, so the editor looks the same on every OS.
 *
 * Monaco measures glyphs from this exact string, so it's a literal stack
 * rather than a CSS var().
 */
export const EDITOR_FONT_FAMILY =
  'Menlo, Monaco, "DejaVu Mono", "Courier New", monospace';
export const EDITOR_FONT_SIZE = 12;
/** VS Code's line height for a font size (it uses ~1.5× on macOS). */
export const lineHeightFor = (fontSize: number) => Math.round(fontSize * 1.5);
