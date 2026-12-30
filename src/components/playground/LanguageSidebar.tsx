"use client";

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

/** Width in px, border included. The workspace subtracts it from the window. */
export const LANGUAGE_SIDEBAR_WIDTH = 48;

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

/** What every link to a language's playground shares, here and in LanguageMenu. */
export const languageLinkProps = (target: LanguageDef, activeSlug: string) => ({
  href: `/${target.slug}/`,
  "aria-current": target.slug === activeSlug ? ("page" as const) : undefined,
  onNavigate: (e: { preventDefault: () => void }) => {
    if (!canSwitchLanguage(target, activeSlug)) e.preventDefault();
  },
});

/** Ref for the active item: brings it into view when the list overflows. */
const revealItem = (el: HTMLLIElement | null) => el?.scrollIntoView({ block: "nearest" });

/**
 * Slim icon strip linking to every language's playground. Hidden on phones
 * with CSS only, below the same 640px as the workspace's COMPACT_BELOW;
 * LanguageMenu takes over there.
 */
export function LanguageSidebar() {
  const { language: activeSlug } = useParams<{ language: string }>();
  return (
    <nav
      aria-label="Languages"
      style={{ width: LANGUAGE_SIDEBAR_WIDTH }}
      className="hidden h-full shrink-0 flex-col border-r border-border bg-background min-[640px]:flex"
    >
      <TooltipProvider>
        <ul className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto py-2 [scrollbar-width:thin]">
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
                        {...languageLinkProps(l, activeSlug)}
                        aria-label={l.name}
                        className={cn(
                          // Inset ring: the scroller would clip an outer one.
                          "flex size-9 items-center justify-center rounded-lg border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                          active
                            ? "border-primary/40 bg-primary/10"
                            : "border-transparent hover:bg-accent",
                        )}
                      >
                        <LanguageIcon
                          icon={l.icon}
                          monogram={l.monogram}
                          color={l.color}
                          className="size-5 text-[10px]"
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
      </TooltipProvider>
    </nav>
  );
}
