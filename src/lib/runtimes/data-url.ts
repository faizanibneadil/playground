/**
 * `data:` URLs (not blob URLs) are used for everything handed to the
 * sandboxed preview iframe / workers: they aren't origin-bound, so an
 * opaque-origin iframe can load them, and script errors keep their full
 * message instead of being masked as "Script error.".
 */
export function toDataUrl(mimeType: string, source: string, name?: string): string {
  // encodeURIComponent leaves ' unescaped, which would break single-quoted attributes.
  const encoded = encodeURIComponent(source).replace(/'/g, "%27");
  // The file name rides along as a MIME parameter, so error messages that
  // quote the URL can be rewritten to it (see CLEAN_TEXT_SOURCE).
  const label = name ? `;name=${encodeURIComponent(name)}` : "";
  return `data:${mimeType}${label};charset=utf-8,${encoded}`;
}
