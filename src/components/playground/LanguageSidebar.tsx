"use client";

import { User } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { draftsAvailable } from "@/lib/drafts";
import { LANGUAGES, type LanguageDef } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";

/** Width in px, as wide as Discord's server list (40px icons, 16px each side).
 * The workspace subtracts it from the window. */
export const LANGUAGE_SIDEBAR_WIDTH = 72;

/**
 * Whether a click on `target` should navigate. The open language stays put, so
 * a saved project's ?query survives. Work is kept as a local draft
 * (lib/drafts), so only a browser that can't keep drafts asks first.
 */
function canSwitchLanguage(target: LanguageDef, activeSlug: string): boolean {
  if (target.slug === activeSlug) return false;
  return (
    draftsAvailable() ||
    window.confirm(
      `Switch to ${target.name}? This browser can't keep a draft, so unsaved changes here will be lost.`,
    )
  );
}

/** Ref for the active item: brings it into view when the list overflows. */
const revealItem = (el: HTMLLIElement | null) => el?.scrollIntoView({ block: "nearest" });

/**
 * Slim strip with the logo, an icon linking to every language's playground,
 * and the account button. Hidden on phones with CSS only, below the same
 * 640px as the workspace's COMPACT_BELOW.
 * People there switch from the home page.
 */
export function LanguageSidebar() {
  const { language: activeSlug } = useParams<{ language: string }>();
  return (
    <aside
      style={{ width: LANGUAGE_SIDEBAR_WIDTH }}
      className="hidden h-full shrink-0 flex-col bg-background min-[640px]:flex"
    >
      {/* As tall as the top bar beside it. */}
      <div
        role="img"
        aria-label="Code Playground"
        className="flex h-14 shrink-0 items-center justify-center"
      >
        <BrandMark className="size-10 rounded-xl text-base" />
      </div>
      <TooltipProvider>
        <nav aria-label="Languages" className="flex min-h-0 flex-1 flex-col">
          {/* Centred, or scrolling from the top once the icons don't fit. */}
          <ul className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-2 overflow-x-hidden overflow-y-auto py-2 [scrollbar-width:thin]">
            {LANGUAGES.map((l) => {
              const active = l.slug === activeSlug;
              return (
                <li
                  key={l.slug}
                  ref={active ? revealItem : undefined}
                  className="shrink-0 scroll-my-2"
                >
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Link
                          href={`/${l.slug}/`}
                          aria-label={l.name}
                          aria-current={active ? "page" : undefined}
                          onNavigate={(e) => {
                            if (!canSwitchLanguage(l, activeSlug)) e.preventDefault();
                          }}
                          className={cn(
                            // Inset ring: the scroller would clip an outer one.
                            "flex size-10 items-center justify-center rounded-xl border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                            active
                              ? "border-primary/40 bg-primary/10"
                              : "border-border bg-panel hover:bg-accent",
                          )}
                        >
                          <LanguageIcon
                            icon={l.icon}
                            monogram={l.monogram}
                            color={l.color}
                            className="size-6 text-xs"
                          />
                        </Link>
                      }
                    />
                    <TooltipContent side="right" sideOffset={8}>
                      {l.name}
                    </TooltipContent>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        </nav>
      </TooltipProvider>
      <div className="flex h-14 shrink-0 items-center justify-center">
        {/* Placeholder until accounts exist: does nothing yet. */}
        <button
          type="button"
          aria-label="Account"
          className="flex size-10 items-center justify-center rounded-xl border border-border bg-panel text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <User className="size-5" />
        </button>
      </div>
    </aside>
  );
}
