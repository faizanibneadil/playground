"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/use-media-query";
import { LANGUAGES, type LanguageDef } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { languageLinkProps } from "./LanguageSidebar";

/** Header language switcher for phones, where the languages sidebar is hidden. */
export function LanguageMenu({ lang }: { lang: LanguageDef }) {
  const [open, setOpen] = useState(false);
  // CSS hides the button once the sidebar shows; the portalled list needs closing.
  const hasSidebar = useMediaQuery("(min-width: 640px)");
  if (open && hasSidebar) setOpen(false);
  const label = `Language: ${lang.name}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        title={label}
        aria-label={label}
        className="flex h-9 shrink-0 items-center gap-0.5 rounded-lg border border-border bg-panel px-1.5 shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring min-[640px]:hidden"
      >
        <LanguageIcon
          icon={lang.icon}
          monogram={lang.monogram}
          color={lang.color}
          className="size-5 text-[10px]"
        />
        <ChevronDown className="size-3 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        aria-label="Languages"
        align="end"
        className="max-h-(--available-height) w-56 overflow-y-auto p-1"
      >
        <ul>
          {LANGUAGES.map((l) => (
            <li key={l.slug}>
              <Link
                {...languageLinkProps(l, lang.slug)}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-md px-3 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  l.slug === lang.slug ? "bg-primary/10" : "hover:bg-accent",
                )}
              >
                <LanguageIcon
                  icon={l.icon}
                  monogram={l.monogram}
                  color={l.color}
                  className="size-5 text-[10px]"
                />
                <span className="flex-1">{l.name}</span>
                {l.slug === lang.slug && <Check className="size-4" />}
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
