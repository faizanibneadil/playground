"use client";

import { useEffect, useEffectEvent } from "react";
import { usePlayground } from "@/context/playground-context";
import { hasTheoryContent } from "@/lib/theory";
import { AiChatPanel, useAgentChat } from "./AiChatPanel";
import { ConsolePanel } from "./ConsolePanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { OutputPanel } from "./OutputPanel";
import { PanelDock } from "./PanelSwitcher";
import { TerminalPanel } from "./TerminalPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/** One screen: top bar, then the panels the user has open (see lib/layout),
 * and on phones the panel switches along the bottom. */
export function Playground() {
  const agentChat = useAgentChat();
  return (
    <WorkspaceProvider>
      <div className="flex h-dvh flex-col bg-background">
        <TopBar />
        <Workspace
          panels={{
            files: <FileExplorer />,
            editor: <EditorPanel />,
            output: <OutputPanel />,
            console: <ConsolePanel />,
            terminal: <TerminalPanel />,
            ai: <AiChatPanel chat={agentChat} />,
            theory: <TheoryCard />,
          }}
        />
        <PhoneDock />
      </div>
      <Shortcuts />
    </WorkspaceProvider>
  );
}

function PhoneDock() {
  return useWorkspace().mode === "pair" ? <PanelDock /> : null;
}

function Shortcuts() {
  const { state } = usePlayground();
  const { open, run } = useWorkspace();

  const onRun = useEffectEvent(run);
  useEffect(() => {
    // Ctrl/Cmd + Enter runs the code from anywhere (Monaco included).
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        onRun();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // A saved project that comes with lesson notes opens the Theory panel.
  const showTheory = useEffectEvent(() => {
    if (hasTheoryContent(state.theory)) open("theory");
  });
  // Runs when a saved project loads.
  useEffect(() => {
    if (state.playgroundId) showTheory();
  }, [state.playgroundId]);

  return null;
}
