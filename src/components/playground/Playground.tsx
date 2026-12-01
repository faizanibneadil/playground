"use client";

import { Globe, SquareTerminal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { usePlayground } from "@/context/playground-context";
import { AiChatPanel } from "./AiChatPanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { LanguagePanelProvider, LanguagesPanel } from "./LanguagesPanel";
import { OutputPanel } from "./OutputPanel";
import { ShortcutsPanel } from "./ShortcutsPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/**
 * Layout: top bar, then a horizontally scrollable row of panel cards —
 * Files | Editor | Preview/Output | AI Chat | Theory. Each card can be
 * resized (the workspace grows and scrolls rather than squeezing the
 * others) and closed; a closed panel stays in place as a slim rail (icon +
 * vertical label) that opens it again on click. Closing
 * the last panel returns to the initial state: "/" with no language.
 */
export function Playground() {
  const { state, lang } = usePlayground();
  const router = useRouter();

  function leaveProject() {
    const edited =
      state.theory.replace(/<[^>]*>/g, "").trim() !== "" ||
      state.files.length !== lang.starter.length ||
      state.files.some(
        (f) => lang.starter.find((s) => s.path === f.path)?.content !== f.content,
      );
    if (
      edited &&
      !window.confirm(
        "Close all panels and go back to the start page? Unsaved changes in this project will be lost.",
      )
    ) {
      return false;
    }
    router.push("/");
    return true;
  }

  return (
    <WorkspaceProvider onEmpty={leaveProject}>
      <LanguagePanelProvider>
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
            rails={{
              // Same icon the open panel's header shows.
              output:
                lang.runtime === "web" || lang.runtime === "react"
                  ? { label: "Preview", icon: Globe }
                  : { label: "Output", icon: SquareTerminal },
            }}
            leading={<LanguagesPanel />}
            trailing={<ShortcutsPanel />}
          />
        </div>
      </LanguagePanelProvider>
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
