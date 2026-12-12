/**
 * Can this browser run the template playground (Wasmer + Edge.js)?
 *
 * Checked as soon as a template page opens, so an unsupported browser sees
 * why right away instead of after downloading the ~90 MB runtime.
 */

export type TemplateSupportProblem =
  /** No WebAssembly at all (or it's switched off). */
  | "webassembly"
  /** No Web Workers: Wasmer runs every process in one. */
  | "workers"
  /** WebAssembly without exception handling's `exnref`, which Edge.js is
   * compiled with: Chrome/Edge < 137, Firefox < 131, Safari < 18.4 — e.g.
   * Chrome 128, the last Chrome for macOS 10.15. */
  | "exnref"
  /** The page didn't get cross-origin isolation, so no SharedArrayBuffer. */
  | "isolation";

export type TemplateSupport =
  | { ok: true }
  | { ok: false; problem: TemplateSupportProblem };

/** Everything that can be checked before the page is cross-origin isolated. */
export function checkTemplateSupport(): TemplateSupport {
  if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
    return { ok: false, problem: "webassembly" };
  }
  if (typeof Worker !== "function") return { ok: false, problem: "workers" };
  if (!supportsWasmExnref()) return { ok: false, problem: "exnref" };
  return { ok: true };
}

/**
 * Edge.js uses WebAssembly exception handling in its final form (`exnref`,
 * `try_table`). Older engines only fail when the command is compiled, after
 * the download ("invalid value type 'exn'"), so validate a tiny module that
 * uses both.
 */
export function supportsWasmExnref(): boolean {
  // (module (func (local exnref) try_table end))
  // biome-ignore format: one row per module section.
  const module = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // magic, version
    0x01, 0x04, 0x01, 0x60, 0x00, 0x00, // type: () -> ()
    0x03, 0x02, 0x01, 0x00, // one function of type 0
    0x0a, 0x0a, 0x01, 0x08, // code: one body, 8 bytes
    0x01, 0x01, 0x69, // one local of type exnref
    0x1f, 0x40, 0x00, 0x0b, // try_table (no catches) end
    0x0b, // end
  ]);
  try {
    return WebAssembly.validate(module);
  } catch {
    return false;
  }
}
