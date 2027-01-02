"use client";

import type { ReactNode } from "react";
import { Codicon, type CodiconName } from "@/components/icons/Codicon";
import { usePlayground } from "@/context/playground-context";
import { useEditorStatus } from "@/lib/monaco/status";
import { cn } from "@/lib/utils";
import { useVmStatus, type VmStatus } from "@/lib/vivari/session";
import { useWorkspace } from "./workspace";

const WEB: Record<VmStatus["phase"], [string, CodiconName]> = {
  booting: ["Starting", "loading"],
  installing: ["Installing packages", "loading"],
  starting: ["Starting the server", "loading"],
  ready: ["Server running", "pass"],
  stopped: ["Server stopped", "circle-slash"],
  failed: ["Could not start", "error"],
};

const ITEM =
  "flex h-full shrink-0 items-center mx-[3px] gap-1 rounded-md px-[5px] whitespace-nowrap text-foreground";

function Item({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        ITEM,
        "outline-none hover:bg-(--status-hover) focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
      )}
    >
      {children}
    </button>
  );
}

/** What is true right now: the server or program, the page's errors, and where
 * the cursor is. */
export function StatusBar() {
  const { state, lang } = usePlayground();
  const { open, isVisible, runner } = useWorkspace();
  const vm = useVmStatus();
  const editor = useEditorStatus();
  const web = lang.kind === "web";
  const errors = state.logs.filter((l) => l.level === "error").length;

  const [text, icon]: [string, CodiconName] =
    web || vm.phase === "failed"
      ? WEB[vm.phase]
      : runner?.running
        ? ["Program running", "loading"]
        : ["Not running", "play"];

  return (
    <footer className="flex h-7 shrink-0 items-center overflow-hidden pr-3 pb-1 pl-2.5 text-xs">
      <Item title="Show the terminal" onClick={() => open("terminal")}>
        <Codicon name={icon} />
        {text}
      </Item>
      {web && (
        <Item title="Show the console" onClick={() => open("console")}>
          <Codicon name="error" />
          {errors}
          <span className="sr-only">{errors === 1 ? "error" : "errors"}</span>
        </Item>
      )}
      {editor && state.activePath && isVisible("editor") && (
        // What doesn't fit wraps to a second line, out of sight.
        <div className="flex h-full min-w-0 flex-1 flex-wrap justify-end overflow-hidden">
          <span className={ITEM}>
            Ln {editor.line}, Col {editor.column}
          </span>
          <span className={ITEM}>{editor.indentation}</span>
          <span className={ITEM}>{editor.language}</span>
        </div>
      )}
    </footer>
  );
}
