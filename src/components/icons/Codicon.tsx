import localFont from "next/font/local";
import { cn } from "@/lib/utils";

/** VS Code's icons: Codicons, Copyright (c) Microsoft Corporation, licensed under
 * CC BY 4.0 (credited in "About and FAQ"). */
const font = localFont({
  src: "../../../node_modules/@vscode/codicons/dist/codicon.ttf",
  display: "block",
  adjustFontFallback: false,
});

/** The ones in use; dist/codicon.csv of the package lists them all. */
const GLYPHS = {
  add: "\uea60",
  book: "\ueaa4",
  "chat-sparkle": "\uec4f",
  check: "\ueab2",
  "chevron-down": "\ueab4",
  "chevron-right": "\ueab6",
  "circle-slash": "\ueabd",
  "clear-all": "\ueabf",
  close: "\uea76",
  code: "\ueac4",
  "debug-console": "\ueb9b",
  "debug-stop": "\uead7",
  discard: "\ueae2",
  edit: "\uea73",
  ellipsis: "\uea7c",
  error: "\uea87",
  files: "\ueaf0",
  info: "\uea74",
  "layout-panel": "\uebf2",
  "layout-panel-off": "\uec01",
  "layout-sidebar-left": "\uebf3",
  "layout-sidebar-left-off": "\uec02",
  "layout-sidebar-right": "\uebf4",
  "layout-sidebar-right-off": "\uec00",
  loading: "\ueb19",
  "new-file": "\uea7f",
  "new-folder": "\uea80",
  "open-preview": "\ueb28",
  pass: "\ueba4",
  play: "\ueb2c",
  refresh: "\ueb37",
  remove: "\ueb3b",
  "screen-full": "\ueb4c",
  "screen-normal": "\ueb4d",
  "settings-gear": "\ueb51",
  terminal: "\uea85",
  wand: "\uebcf",
  warning: "\uea6c",
};

export type CodiconName = keyof typeof GLYPHS;

/** 16px unless `className` sets another text size. */
export function Codicon({ name, className }: { name: CodiconName; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        font.className,
        "inline-block size-[1em] shrink-0 text-base leading-none antialiased select-none",
        name === "loading" && "animate-spin",
        className,
      )}
    >
      {GLYPHS[name]}
    </span>
  );
}
