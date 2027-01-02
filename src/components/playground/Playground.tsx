"use client";

import { type ReactNode, useEffect, useEffectEvent } from "react";
import { ActivityBar } from "./ActivityBar";
import { AiChatPanel, useAgentChat } from "./AiChatPanel";
import { ConsolePanel } from "./ConsolePanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { OutputPanel } from "./OutputPanel";
import { PanelDock } from "./PanelDock";
import { StatusBar } from "./StatusBar";
import { TerminalPanel } from "./TerminalPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/** One screen, laid out as VS Code: title bar, activity bar, the panels the user
 * has open (see lib/layout) and the status bar. Phones have panel switches along
 * the bottom instead of the two bars. */
export function Playground() {
  const agentChat = useAgentChat();
  return (
    <WorkspaceProvider>
      <div className="flex h-dvh flex-col bg-background">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <WideOnly>
            <ActivityBar />
          </WideOnly>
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
        </div>
        <WideOnly fallback={<PanelDock />}>
          <StatusBar />
        </WideOnly>
      </div>
      <Shortcuts />
    </WorkspaceProvider>
  );
}

function WideOnly({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  return useWorkspace().mode === "pair" ? fallback : children;
}

function Shortcuts() {
  const { run } = useWorkspace();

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

  return null;
}
