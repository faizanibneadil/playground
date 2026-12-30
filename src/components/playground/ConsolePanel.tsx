"use client";

import { Trash2 } from "lucide-react";
import { usePlayground } from "@/context/playground-context";
import { ConsoleView } from "./OutputPanel";
import { PANEL_BUTTON, PanelHeader } from "./PanelHeader";

/** What the previewed page logged. */
export function ConsolePanel() {
  const { state, actions } = usePlayground();
  return (
    <section className="flex h-full flex-col" aria-label="Console">
      <PanelHeader id="console">
        <button
          type="button"
          className={PANEL_BUTTON}
          onClick={() => actions.clearLogs()}
          disabled={state.logs.length === 0}
          title="Clear console"
          aria-label="Clear console"
        >
          <Trash2 className="size-4" />
        </button>
      </PanelHeader>
      <div className="min-h-0 flex-1">
        <ConsoleView logs={state.logs} dropped={state.logsDropped} />
      </div>
    </section>
  );
}
