"use client";

import {
  Ban,
  CircleCheck,
  CirclePlay,
  CircleX,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { usePlayground } from "@/context/playground-context";
import { useEditorStatus } from "@/lib/monaco/status";
import { cn } from "@/lib/utils";
import { useVmStatus, type VmStatus } from "@/lib/vivari/session";
import { useWorkspace } from "./workspace";

const WEB: Record<VmStatus["phase"], [string, LucideIcon]> = {
  booting: ["Starting", LoaderCircle],
  installing: ["Installing packages", LoaderCircle],
  starting: ["Starting the server", LoaderCircle],
  ready: ["Server running", CircleCheck],
  stopped: ["Server stopped", Ban],
  failed: ["Could not start", CircleX],
};

const ITEM = "flex h-full shrink-0 items-center gap-1 px-1.5 whitespace-nowrap";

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
        "outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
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

  const [text, Icon]: [string, LucideIcon] =
    web || vm.phase === "failed"
      ? WEB[vm.phase]
      : runner?.running
        ? ["Program running", LoaderCircle]
        : ["Not running", CirclePlay];

  return (
    <footer className="flex h-5.5 shrink-0 items-center overflow-hidden border-t border-border bg-background px-1.5 text-xs text-muted-foreground">
      <Item title="Show the terminal" onClick={() => open("terminal")}>
        <Icon className={cn("size-3.5", Icon === LoaderCircle && "animate-spin")} />
        {text}
      </Item>
      {web && (
        <Item title="Show the console" onClick={() => open("console")}>
          <CircleX className={cn("size-3.5", errors > 0 && "text-destructive")} />
          {errors}
          <span className="sr-only">{errors === 1 ? "error" : "errors"}</span>
        </Item>
      )}
      {editor && state.activePath && isVisible("editor") && (
        <div className="ml-auto flex h-full">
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
