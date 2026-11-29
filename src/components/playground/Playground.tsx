"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { Group, Panel, useDefaultLayout } from "react-resizable-panels";
import { usePlayground } from "@/context/playground-context";
import { AssistantPanel } from "./AssistantPanel";
import { EditorPanel } from "./EditorPanel";
import { FileExplorer } from "./FileExplorer";
import { OutputPanel } from "./OutputPanel";
import { ResizeHandle } from "./ResizeHandle";
import { TopBar } from "./TopBar";

/** localStorage, guarded — it can throw in private mode / blocked storage. */
const layoutStorage = {
  getItem(key: string) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore — the layout still works, it just isn't remembered.
    }
  },
};

const noopSubscribe = () => () => {};

/** false while hydrating server-rendered HTML, true on every client render. */
function useIsHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * Layout: one top bar, then four flush panels — Files | Editor | Output |
 * Assistant — separated only by 1px borders (the borders are the resize
 * handles). Below ~1200px the whole workspace scrolls horizontally instead of
 * squeezing the panels; it always fills the full height.
 */
export function Playground() {
  const { actions } = usePlayground();
  const isHydrated = useIsHydrated();
  const layout = useDefaultLayout({ id: "playground:layout:v2", storage: layoutStorage });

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

  return (
    <div className="flex h-dvh flex-col bg-background">
      <TopBar />
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div className="h-full w-full min-w-[1200px]">
          {/* Saved panel sizes only exist in the browser, so the panels are
              never server-rendered (that would hydrate with default sizes). */}
          {isHydrated && (
            <Group
              orientation="horizontal"
              className="h-full"
              defaultLayout={layout.defaultLayout}
              onLayoutChanged={layout.onLayoutChanged}
              resizeTargetMinimumSize={{ fine: 9, coarse: 24 }}
            >
              <Panel id="files" defaultSize="15%" minSize="170px">
                <FileExplorer />
              </Panel>
              <ResizeHandle />
              <Panel id="editor" defaultSize="37%" minSize="300px">
                <EditorPanel />
              </Panel>
              <ResizeHandle />
              <Panel id="output" defaultSize="28%" minSize="260px">
                <OutputPanel />
              </Panel>
              <ResizeHandle />
              <Panel id="assistant" defaultSize="20%" minSize="240px">
                <AssistantPanel />
              </Panel>
            </Group>
          )}
        </div>
      </div>
    </div>
  );
}
