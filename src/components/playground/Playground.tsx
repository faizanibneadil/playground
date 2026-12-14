"use client";

import { Globe, SquareTerminal } from "lucide-react";
import { useEffect, useEffectEvent } from "react";
import { TemplateOutputPanel } from "@/components/templates/TemplateOutputPanel";
import { usePlayground } from "@/context/playground-context";
import { hasTheoryContent } from "@/lib/theory";
import { AiChatPanel } from "./AiChatPanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { LanguagesPanel } from "./LanguagesPanel";
import { OutputPanel } from "./OutputPanel";
import { ShortcutsPanel } from "./ShortcutsPanel";
import { TheoryCard } from "./TheoryCard";
import { TopBar } from "./TopBar";
import { useWorkspace, Workspace, WorkspaceProvider } from "./workspace";

/**
 * The same playground serves every language and every Vite template
 * (/templates/<slug>, see components/templates/TemplateWorkspace).
 *
 * Layout: top bar, then a horizontally scrollable row of panel cards —
 * Files | Editor | Preview/Output | AI Chat | Theory. Each card can be
 * resized (the workspace grows and scrolls rather than squeezing the
 * others) and closed; a closed panel stays in place as a slim rail (icon +
 * vertical label) that opens it again on click.
 */
export function Playground() {
  const { lang } = usePlayground();

  return (
    <WorkspaceProvider>
      <div className="flex h-full flex-col bg-background">
        <TopBar />
        <Workspace
          panels={{
            files: <FileExplorer />,
            editor: <EditorPanel />,
            // A Vite template runs its dev server instead (same panel slot).
            output: lang.template ? <TemplateOutputPanel /> : <OutputPanel />,
            ai: <AiChatPanel />,
            theory: <TheoryCard />,
          }}
          rails={{
            // Same icon the open panel's header shows.
            output:
              lang.runtime === "web" ||
              lang.runtime === "react" ||
              lang.runtime === "vite"
                ? { label: "Preview", icon: Globe }
                : { label: "Output", icon: SquareTerminal },
          }}
          leading={<LanguagesPanel />}
          trailing={<ShortcutsPanel />}
        />
      </div>
      <Shortcuts />
    </WorkspaceProvider>
  );
}

function Shortcuts() {
  const { state, actions } = usePlayground();
  const { open, compact } = useWorkspace();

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

  // A saved project that comes with lesson notes opens the Theory panel. On
  // phones every panel is already open and "open" would swipe to Theory:
  // the project starts on the editor there.
  const showTheory = useEffectEvent(() => {
    if (!compact && hasTheoryContent(state.theory)) open("theory");
  });
  // Runs when a saved project loads.
  useEffect(() => {
    if (state.playgroundId) showTheory();
  }, [state.playgroundId]);

  return null;
}
