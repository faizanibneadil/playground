"use client";

import { useEffect, useEffectEvent } from "react";
import { usePlatform } from "@/lib/shortcuts";
import { ActivityBar } from "./ActivityBar";
import { AiChatPanel, useAgentChat } from "./AiChatPanel";
import { ConsolePanel } from "./ConsolePanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { OutputPanel } from "./OutputPanel";
import { StatusBar } from "./StatusBar";
import { TerminalPanel } from "./TerminalPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/** One screen, laid out as VS Code at every width: title bar, activity bar, the
 * panels the user has open (see lib/layout) and the status bar. */
export function Playground() {
  const agentChat = useAgentChat();
  return (
    <WorkspaceProvider>
      <div className="flex h-dvh flex-col bg-background pb-[env(safe-area-inset-bottom)]">
        <TopBar />
        <div className="flex min-h-0 flex-1 px-1 pb-1">
          <ActivityBar />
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
        <StatusBar />
      </div>
      <Shortcuts />
    </WorkspaceProvider>
  );
}

function Shortcuts() {
  const { run, toggleDock } = useWorkspace();
  const mac = usePlatform() === "mac";

  // From anywhere, Monaco and the terminal included: they never see these keys.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    let act: (() => void) | undefined;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") act = run;
    else if ((mac ? e.metaKey : e.ctrlKey) && !e.shiftKey && !e.altKey) {
      // In the notes Ctrl+B is bold.
      const notes = (e.target as Element).closest?.(".bn-editor");
      if (e.code === "KeyB" && !notes) act = () => toggleDock("left");
      if (e.code === "KeyJ") act = () => toggleDock("bottom");
    }
    if (!act) return;
    e.preventDefault();
    if (e.key !== "Enter") e.stopPropagation();
    if (!e.repeat) act();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  return null;
}
