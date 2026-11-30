"use client";

import { useEffect, useEffectEvent } from "react";
import { usePlayground } from "@/context/playground-context";
import { AiChatPanel } from "./AiChatPanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { OutputPanel } from "./OutputPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/**
 * Layout: top bar, then a horizontally scrollable row of panel cards —
 * Files | Editor | Preview/Output | AI Chat | Theory. Each card can be
 * resized (the workspace grows and scrolls rather than squeezing the
 * others) and closed; closed panels come back from the top bar.
 */
export function Playground() {
  return (
    <WorkspaceProvider>
      <div className="flex h-dvh flex-col bg-background">
        <TopBar />
        <Workspace
          panels={{
            files: <FileExplorer />,
            editor: <EditorPanel />,
            output: <OutputPanel />,
            ai: <AiChatPanel />,
            theory: <TheoryCard />,
          }}
        />
      </div>
      <Shortcuts />
    </WorkspaceProvider>
  );
}

function Shortcuts() {
  const { state, actions } = usePlayground();
  const { open } = useWorkspace();

  const run = useEffectEvent(() => void actions.refresh());
  useEffect(() => {
    // Ctrl/Cmd + Enter runs the code from anywhere (Monaco included).
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // A saved project that comes with lesson notes opens the Theory panel.
  const showTheory = useEffectEvent(() => {
    if (state.theory.replace(/<[^>]*>/g, "").trim()) open("theory");
  });
  // Runs when a saved project loads.
  useEffect(() => {
    if (state.playgroundId) showTheory();
  }, [state.playgroundId]);

  return null;
}
