"use client";

import { type Shortcut, shortcutKeys, usePlatform } from "@/lib/shortcuts";

export function ShortcutKeys({ shortcut }: { shortcut: Shortcut }) {
  const platform = usePlatform();
  return (
    <span className="flex shrink-0 gap-1">
      {shortcutKeys(shortcut, platform).map((k) => (
        <kbd
          key={k}
          className="flex h-6 min-w-6 items-center justify-center rounded-md bg-foreground/8 px-1.5 font-sans text-[13px] text-muted-foreground"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}
