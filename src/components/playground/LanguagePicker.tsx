"use client";

import { LayoutGrid } from "lucide-react";
import { useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LANGUAGES, type LanguageDef } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";

/**
 * The first button in the top bar. It doubles as the logo: with no language
 * selected (the landing page) it shows the playground logo, otherwise the
 * selected language's icon. Opens the language grid either way.
 */
export function LanguagePicker({
  current,
  onChoose,
}: {
  current: LanguageDef | null;
  onChoose: (target: LanguageDef) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = current
    ? `Language: ${current.name}. Change language`
    : "Playground — choose a language";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        title={current ? `Language: ${current.name}` : "Choose a language"}
        aria-label={label}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-panel text-foreground shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:bg-accent"
      >
        {current ? (
          <LanguageIcon
            icon={current.icon}
            monogram={current.monogram}
            color={current.color}
          />
        ) : (
          <BrandMark />
        )}
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-auto p-2">
        <div className="flex items-center gap-2 px-1 pb-2 text-[11px] font-medium text-muted-foreground">
          <LayoutGrid className="size-3.5" />
          Languages
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LANGUAGES.map((l) => {
            const active = l.slug === current?.slug;
            return (
              <button
                key={l.slug}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setOpen(false);
                  if (!active) onChoose(l);
                }}
                className={cn(
                  "flex w-28 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-center text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/50 bg-primary/10"
                    : "border-transparent hover:border-border hover:bg-accent",
                )}
              >
                <LanguageIcon
                  icon={l.icon}
                  monogram={l.monogram}
                  color={l.color}
                  className="size-6 text-[10px]"
                />
                <span
                  className={cn(
                    "w-full whitespace-nowrap text-[11px] leading-tight font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {l.name}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
