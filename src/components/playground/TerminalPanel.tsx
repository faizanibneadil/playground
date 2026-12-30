"use client";

import { PanelHeader } from "./PanelHeader";

/** The terminal's place in the workspace. There is no shell behind it yet. */
export function TerminalPanel() {
  return (
    <section className="flex h-full flex-col" aria-label="Terminal">
      <PanelHeader id="terminal" />
      <div className="min-h-0 flex-1 overflow-auto p-3 text-[13px] leading-relaxed text-muted-foreground">
        <p className="font-mono">
          <span className="text-primary">$</span> coming soon
        </p>
        <p className="mt-1.5 max-w-[48ch]">
          You can place and resize this panel now. Commands will work once the terminal is
          added.
        </p>
      </div>
    </section>
  );
}
