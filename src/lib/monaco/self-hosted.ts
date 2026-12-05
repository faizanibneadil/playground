import { loader } from "@monaco-editor/react";

/**
 * Loads Monaco from this site (public/runtimes/monaco, copied by
 * scripts/prepare-runtimes.mjs) instead of the jsDelivr CDN. Cross-origin
 * isolated pages (the /templates playgrounds) block cross-origin scripts
 * and workers that don't send a Cross-Origin-Resource-Policy header.
 * Call before the first editor mounts.
 */
export function selfHostMonaco() {
  loader.config({ paths: { vs: "/runtimes/monaco/vs" } });
}
