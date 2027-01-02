/**
 * The editor's font: JetBrains Mono, self-hosted (see app/layout.tsx), so code
 * looks the same on every OS. Monaco measures glyphs from this exact string,
 * so it's a literal stack rather than a CSS var().
 */
export const EDITOR_FONT_FAMILY = '"JetBrains Mono", Menlo, Monaco, monospace';
/** The same font with the line height VS Code's terminal has (globals.css); xterm
 * takes the height from the font and can only add to it. */
export const TERMINAL_FONT_FAMILY = `"JetBrains Mono Terminal", ${EDITOR_FONT_FAMILY}`;
export const EDITOR_FONT_SIZE = 14;
export const lineHeightFor = (fontSize: number) => Math.round(fontSize * 1.35);
