"use client";

import { useEffect, useState } from "react";

/**
 * Font zoom shortcuts shared by the code editor and the Theory notes:
 *
 *   Ctrl/Cmd + Shift + "+"  (or Ctrl/Cmd + "=")  → bigger
 *   Ctrl/Cmd + Shift + "-"  (or Ctrl/Cmd + "-")  → smaller
 *   Ctrl/Cmd + 0                                  → default size
 *
 * A bare Shift + "+" can't be used: Shift + "=" is how "+" (and Shift + "-"
 * is how "_") gets typed, so it would make those characters untypeable.
 * The physical key (`code`) is matched so it works on every layout, with or
 * without Shift. Callers preventDefault, which also stops browser zoom.
 */
export function fontZoomStep(e: KeyboardEvent): 1 | -1 | 0 | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  switch (e.code) {
    case "Equal":
    case "NumpadAdd":
      return 1;
    case "Minus":
    case "NumpadSubtract":
      return -1;
    case "Digit0":
    case "Numpad0":
      return e.shiftKey ? null : 0;
    default:
      return null;
  }
}

interface FontZoomOptions {
  storageKey: string;
  defaultSize: number;
  min?: number;
  max?: number;
}

function readSize(key: string, fallback: number, min: number, max: number) {
  try {
    const n = Number(window.localStorage.getItem(key));
    if (Number.isFinite(n) && n >= min && n <= max) return n;
  } catch {
    // Storage blocked — use the default.
  }
  return fallback;
}

/** A remembered font size plus a handler that applies a zoom step. */
export function useFontZoom({
  storageKey,
  defaultSize,
  min = 8,
  max = 32,
}: FontZoomOptions) {
  const [size, setSize] = useState(defaultSize);

  // Restore after mount (no localStorage during prerendering).
  useEffect(() => {
    setSize(readSize(storageKey, defaultSize, min, max));
  }, [storageKey, defaultSize, min, max]);

  function zoom(step: 1 | -1 | 0) {
    setSize((current) => {
      const next =
        step === 0 ? defaultSize : Math.min(max, Math.max(min, current + step));
      try {
        if (next === defaultSize) window.localStorage.removeItem(storageKey);
        else window.localStorage.setItem(storageKey, String(next));
      } catch {
        // Not remembered, still applied.
      }
      return next;
    });
  }

  /** Handles a keydown; returns true when it was a zoom shortcut. */
  function handleKeyDown(e: KeyboardEvent): boolean {
    const step = fontZoomStep(e);
    if (step === null) return false;
    e.preventDefault();
    e.stopPropagation();
    zoom(step);
    return true;
  }

  return { size, zoom, handleKeyDown };
}
