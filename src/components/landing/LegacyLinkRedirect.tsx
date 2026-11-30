"use client";

import { useEffect } from "react";

/**
 * "/" used to be the HTML playground, so older saved/shared links look like
 * /?playgroundId=… or /?shortURL=…. Send those to /html/ (which loads the
 * record and then moves to the record's own language).
 */
export function LegacyLinkRedirect() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("playgroundId") || params.has("shortURL")) {
      window.location.replace(`/html/${window.location.search}`);
    }
  }, []);
  return null;
}
