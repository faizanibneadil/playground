/**
 * A project name while it is typed: letters and digits of any script, lowercase,
 * words separated by single hyphens.
 */
export function sanitizeProjectNameInput(raw: string): string {
  return (
    raw
      .replace(/\s+/g, "-")
      // Marks are vowel signs; the joiners are spelling in Persian, Urdu and Hindi.
      .replace(/[^\p{L}\p{M}\p{N}\p{Join_Control}-]/gu, "")
      .replace(/-{2,}/g, "-")
      .toLowerCase()
  );
}

export const DEFAULT_PROJECT_NAME = "untitled-playground";
