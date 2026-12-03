/**
 * Theory notes are stored as a JSON string holding a BlockNote document:
 *
 *   { "format": "blocknote", "blocks": [...], "fonts": { ... } }
 *
 * Anything else (e.g. HTML written by the old Tiptap editor) is not
 * supported: it is dropped and the notes open empty.
 */

export const THEORY_FORMAT = "blocknote";

/** A BlockNote block as saved (kept loose: BlockNote owns the shape). */
export interface TheoryBlock {
  id?: string;
  type: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children?: TheoryBlock[];
}

export interface TheoryDoc {
  blocks: TheoryBlock[];
}

function isBlock(value: unknown): value is TheoryBlock {
  if (typeof value !== "object" || value === null) return false;
  const b = value as TheoryBlock;
  return (
    typeof b.type === "string" &&
    (b.children === undefined || (Array.isArray(b.children) && b.children.every(isBlock)))
  );
}

/** Parses saved notes; null for empty, legacy or malformed content. */
export function parseTheory(raw: string): TheoryDoc | null {
  if (!raw || raw[0] !== "{") return null;
  try {
    const data = JSON.parse(raw) as { format?: unknown; blocks?: unknown };
    if (data.format !== THEORY_FORMAT) return null;
    if (!Array.isArray(data.blocks) || !data.blocks.every(isBlock)) return null;
    return { blocks: data.blocks };
  } catch {
    return null;
  }
}

function blockHasContent(block: TheoryBlock): boolean {
  if (block.type !== "paragraph") return true;
  if (Array.isArray(block.content) && block.content.length > 0) return true;
  return (block.children ?? []).some(blockHasContent);
}

/** Serializes a document; "" when it holds nothing but empty paragraphs. */
export function serializeTheory(doc: TheoryDoc): string {
  if (!doc.blocks.some(blockHasContent)) return "";
  return JSON.stringify({ format: THEORY_FORMAT, blocks: doc.blocks });
}

/** Keeps supported notes as they are; anything else becomes "". */
export function sanitizeTheory(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const doc = parseTheory(raw);
  return doc ? serializeTheory(doc) : "";
}

/** Whether the notes hold anything worth showing. */
export function hasTheoryContent(raw: string): boolean {
  return sanitizeTheory(raw) !== "";
}
