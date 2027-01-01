"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePlayground } from "@/context/playground-context";
import { draftsAvailable } from "@/lib/drafts";
import { LANGUAGES } from "@/lib/languages";
import { cn } from "@/lib/utils";

const GROUPS = [
  { id: "language", label: "Languages" },
  { id: "template", label: "Templates" },
] as const;

/** The open language; opens the list of all of them. */
export function LanguagePicker() {
  const { lang } = usePlayground();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Language: ${lang.name}. Change language`}
        title="Change language"
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] pointer-coarse:h-9 outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-foreground/10"
      >
        <LanguageIcon {...lang} className="size-4.5 text-[9px]" />
        <span className="max-lg:hidden">{lang.name}</span>
        <ChevronDown className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="max-h-(--available-height) w-[min(22rem,calc(100vw-1rem))] gap-1 overflow-y-auto p-1.5 shadow-pop ring-0"
      >
        {GROUPS.map(({ id, label }) => (
          <nav key={id} aria-labelledby={`picker-${id}`}>
            <p
              id={`picker-${id}`}
              className="px-2 pt-1 pb-1.5 text-[13px] text-muted-foreground"
            >
              {label}
            </p>
            <div className="grid grid-cols-2 gap-1">
              {LANGUAGES.filter((l) => l.group === id).map((l) => {
                const active = l.slug === lang.slug;
                return (
                  <Link
                    key={l.slug}
                    href={`/${l.slug}/`}
                    aria-current={active ? "page" : undefined}
                    onNavigate={(e) => {
                      setOpen(false);
                      // Work is kept as a draft; ask only without one.
                      if (
                        active ||
                        (!draftsAvailable() &&
                          !window.confirm(
                            `Switch to ${l.name}? This browser can't keep a draft, so your changes here will be lost.`,
                          ))
                      )
                        e.preventDefault();
                    }}
                    className={cn(
                      "flex h-8 pointer-coarse:h-11 items-center gap-2.5 rounded-md px-2 text-[13px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                      active && "bg-accent",
                    )}
                  >
                    <LanguageIcon {...l} className="size-5 text-[10px]" />
                    <span className="min-w-0 flex-1 truncate">{l.name}</span>
                    {active && <Check className="size-4 shrink-0 text-link" />}
                  </Link>
                );
              })}
            </div>
          </nav>
        ))}
      </PopoverContent>
    </Popover>
  );
}
