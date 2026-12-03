/**
 * Fonts the Theory notes can use for headings and for body text. Each is
 * self-hosted via @fontsource (imported by the Theory panel).
 */
export interface TheoryFont {
  id: string;
  label: string;
  family: string;
}

export const THEORY_FONTS: TheoryFont[] = [
  {
    id: "instrument-sans",
    label: "Instrument Sans",
    family: '"Instrument Sans", sans-serif',
  },
  { id: "oxanium", label: "Oxanium", family: '"Oxanium", sans-serif' },
  { id: "inter", label: "Inter", family: '"Inter", sans-serif' },
  { id: "space-grotesk", label: "Space Grotesk", family: '"Space Grotesk", sans-serif' },
  { id: "lora", label: "Lora", family: '"Lora", serif' },
  { id: "merriweather", label: "Merriweather", family: '"Merriweather", serif' },
];

export interface TheoryFonts {
  heading: string;
  text: string;
}

export const DEFAULT_THEORY_FONTS: TheoryFonts = {
  heading: "instrument-sans",
  text: "oxanium",
};

/** The font with this id, or the given role's default. */
export function theoryFont(id: string | undefined, role: keyof TheoryFonts): TheoryFont {
  return (
    THEORY_FONTS.find((f) => f.id === id) ??
    (THEORY_FONTS.find((f) => f.id === DEFAULT_THEORY_FONTS[role]) as TheoryFont)
  );
}
