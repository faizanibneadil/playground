"use client";

import { Keyboard, Mouse, X } from "lucide-react";
import { useState } from "react";
import { SHORTCUT_GROUPS, shortcutKeys, usePlatform } from "@/lib/shortcuts";
import { PanelRail, revealInWorkspace } from "./workspace";

/**
 * Always-last strip of the workspace listing the keyboard shortcuts for the
 * viewer's platform. Deliberately not a card: no border, no background and
 * not resizable. Starts closed as a rail, like the panels; X closes it again.
 */
export function ShortcutsPanel() {
  const platform = usePlatform();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <PanelRail
        railId="shortcuts"
        icon={Keyboard}
        iconClass="bg-primary/12 text-primary"
        label="Shortcuts"
        onOpen={() => {
          setOpen(true);
          revealInWorkspace("[data-shortcuts-panel]");
        }}
      />
    );
  }
  return (
    <aside
      aria-label="Keyboard shortcuts"
      data-shortcuts-panel
      className="flex h-full w-72 shrink-0 flex-col"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-3">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/12 text-primary">
          <Keyboard className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">Shortcuts</span>
        <span className="text-[10px] text-muted-foreground">
          {platform === "mac" ? "macOS" : "Windows / Linux"}
        </span>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          title="Close Shortcuts"
          aria-label="Close Shortcuts panel"
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pt-1 pb-4">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3 className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group.title}
            </h3>
            <dl className="space-y-1">
              {group.items.map((s) => (
                <div
                  key={s.action}
                  className="flex items-center justify-between gap-3 py-0.5"
                >
                  <dt className="min-w-0 text-[12px] leading-tight text-foreground/90">
                    {s.action}
                  </dt>
                  <dd className="flex shrink-0 items-center gap-0.5">
                    {shortcutKeys(s, platform).map((k, i) => (
                      <kbd
                        // biome-ignore lint/suspicious/noArrayIndexKey: keys can repeat.
                        key={i}
                        className="flex h-[22px] min-w-5 items-center justify-center rounded border border-border border-b-2 px-1 font-mono text-[10.5px] leading-4 text-muted-foreground"
                      >
                        {k === "wheel" ? (
                          <Mouse className="size-3.5" aria-label="Mouse wheel" />
                        ) : (
                          k
                        )}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </aside>
  );
}
