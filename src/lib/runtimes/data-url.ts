/**
 * `data:` URLs (not blob URLs) are used for everything handed to the
 * sandboxed preview iframe / workers: they aren't origin-bound, so an
 * opaque-origin iframe can load them, and script errors keep their full
 * message instead of being masked as "Script error.".
 */
export function toDataUrl(mimeType: string, source: string): string {
  // encodeURIComponent leaves ' unescaped, which would break single-quoted attributes.
  const encoded = encodeURIComponent(source).replace(/'/g, "%27");
  return `data:${mimeType};charset=utf-8,${encoded}`;
}
