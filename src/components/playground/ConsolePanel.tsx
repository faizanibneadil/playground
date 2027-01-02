"use client";

import { usePlayground } from "@/context/playground-context";
import { ConsoleView } from "./OutputPanel";
import { PanelButton } from "./PanelButton";
import { PanelHeader } from "./PanelHeader";

/** What the previewed page logged. */
export function ConsolePanel() {
  const { state, actions } = usePlayground();
  return (
    <section className="flex h-full flex-col" aria-label="Console">
      <PanelHeader id="console">
        <PanelButton
          icon="clear-all"
          label="Clear console"
          onClick={() => actions.clearLogs()}
          disabled={state.logs.length === 0}
        />
      </PanelHeader>
      <div className="min-h-0 flex-1">
        <ConsoleView logs={state.logs} dropped={state.logsDropped} />
      </div>
    </section>
  );
}
