"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Check,
  ChevronRight,
  FoldHorizontal,
  Type,
  UnfoldHorizontal,
} from "lucide-react";
import type { ReactNode } from "react";

import { THEORY_FONTS, type TheoryFonts, theoryFont } from "@/lib/theory-fonts";
import { cn } from "@/lib/utils";

export type TheoryWidth = "default" | "wide";

const WIDTH_KEY = "playground:theory-width";

/** The page width last picked in this browser (a viewing preference). */
export function loadTheoryWidth(): TheoryWidth {
  try {
    return window.localStorage.getItem(WIDTH_KEY) === "wide" ? "wide" : "default";
  } catch {
    return "default";
  }
}

export function saveTheoryWidth(width: TheoryWidth) {
  try {
    window.localStorage.setItem(WIDTH_KEY, width);
  } catch {
    // Storage unavailable (private mode…) — the choice lasts for this visit.
  }
}

const BUTTON_CLASS = cn(
  "flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors",
  "hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1",
  "data-[popup-open]:bg-accent data-[popup-open]:text-foreground",
);

const POPUP_CLASS = cn(
  "min-w-44 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl outline-none",
  "transition-[opacity,transform] duration-150",
  "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
  "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
);

const ITEM_CLASS = cn(
  "flex cursor-default items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm outline-none select-none",
  "data-[highlighted]:bg-accent data-[popup-open]:bg-accent",
);

const ROLES: { role: keyof TheoryFonts; label: string }[] = [
  { role: "heading", label: "Heading font" },
  { role: "text", label: "Text font" },
];

/** Dropdown with a Heading font and a Text font option, each listing the
 * Theory fonts (shown in their own typeface). */
export function FontPicker({
  fonts,
  onChange,
}: {
  fonts: TheoryFonts;
  onChange: (fonts: TheoryFonts) => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="Fonts" title="Fonts" className={BUTTON_CLASS}>
        <Type className="size-4" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" sideOffset={10} className="z-50">
          <Menu.Popup className={POPUP_CLASS}>
            {ROLES.map(({ role, label }) => (
              <Menu.SubmenuRoot key={role}>
                <Menu.SubmenuTrigger className={ITEM_CLASS}>
                  <span className="flex-1">{label}</span>
                  <span className="text-xs text-muted-foreground">
                    {theoryFont(fonts[role], role).label}
                  </span>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner sideOffset={6} className="z-50">
                    <Menu.Popup className={POPUP_CLASS}>
                      <Menu.RadioGroup
                        value={theoryFont(fonts[role], role).id}
                        onValueChange={(id: string) => onChange({ ...fonts, [role]: id })}
                      >
                        {THEORY_FONTS.map((font) => (
                          <Menu.RadioItem
                            key={font.id}
                            value={font.id}
                            closeOnClick
                            className={ITEM_CLASS}
                            style={{ fontFamily: font.family }}
                          >
                            <span className="flex size-4 items-center justify-center">
                              <Menu.RadioItemIndicator>
                                <Check className="size-3.5" />
                              </Menu.RadioItemIndicator>
                            </span>
                            {font.label}
                          </Menu.RadioItem>
                        ))}
                      </Menu.RadioGroup>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(BUTTON_CLASS, active && "bg-accent text-foreground")}
    >
      {children}
    </button>
  );
}

/**
 * Floating toolbar pinned near the bottom of the Theory panel, centred
 * horizontally. It does not move with the content.
 */
export function TheoryToolbar({
  width,
  onWidthChange,
  children,
}: {
  width: TheoryWidth;
  onWidthChange: (width: TheoryWidth) => void;
  children?: ReactNode;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Theory page"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-border bg-popover p-1 shadow-lg"
    >
      <ToolbarButton
        label="Default width"
        active={width === "default"}
        onClick={() => onWidthChange("default")}
      >
        <FoldHorizontal className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Wide page"
        active={width === "wide"}
        onClick={() => onWidthChange("wide")}
      >
        <UnfoldHorizontal className="size-4" />
      </ToolbarButton>
      {children && <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />}
      {children}
    </div>
  );
}
