"use client";

import { useSyncExternalStore } from "react";

/**
 * The app's keyboard shortcuts, written once and shown per platform.
 *
 * Keys are tokens: "mod" is Cmd on macOS and Ctrl elsewhere; "ctrl" is
 * Control on every platform (Monaco's Go to Line, for example).
 */
export type Platform = "mac" | "other";

export interface Shortcut {
  action: string;
  keys: string[];
  /** Different keys on macOS, when Monaco/VS Code use a different combo there. */
  macKeys?: string[];
}

export interface ShortcutGroup {
  title: string;
  items: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Code",
    items: [
      { action: "Run the project", keys: ["mod", "enter"] },
      { action: "Format the file", keys: ["shift", "alt", "F"] },
      { action: "Toggle word wrap", keys: ["alt", "Z"] },
      { action: "Toggle the side bar", keys: ["mod", "B"] },
      { action: "Toggle the bottom panel", keys: ["mod", "J"] },
    ],
  },
  {
    title: "Font size",
    items: [
      { action: "Bigger (editor / Theory)", keys: ["mod", "shift", "+"] },
      { action: "Smaller (editor / Theory)", keys: ["mod", "shift", "−"] },
      { action: "Reset", keys: ["mod", "0"] },
    ],
  },
];

const LABELS: Record<Platform, Record<string, string>> = {
  mac: { mod: "⌘", ctrl: "⌃", alt: "⌥", shift: "⇧", enter: "↵" },
  other: { mod: "Ctrl", ctrl: "Ctrl", alt: "Alt", shift: "Shift", enter: "Enter" },
};

/** Display labels for one shortcut on a platform. */
export function shortcutKeys(s: Shortcut, platform: Platform): string[] {
  const keys = platform === "mac" ? (s.macKeys ?? s.keys) : s.keys;
  return keys.map((k) => LABELS[platform][k] ?? k);
}

function detectPlatform(): Platform {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const name = nav.userAgentData?.platform || nav.platform || nav.userAgent;
  return /mac|iphone|ipad|ipod/i.test(name) ? "mac" : "other";
}

/** "mac" on macOS/iOS, "other" elsewhere (and while prerendering). */
export function usePlatform(): Platform {
  return useSyncExternalStore(
    () => () => {},
    detectPlatform,
    () => "other",
  );
}
