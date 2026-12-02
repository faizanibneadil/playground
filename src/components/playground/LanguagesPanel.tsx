"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { LANGUAGE_BLURBS } from "@/components/landing/content";
import { usePlayground } from "@/context/playground-context";
import { draftsAvailable } from "@/lib/drafts";
import { LANGUAGES, type LanguageDef } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { PANELS, PanelRail, useWorkspace } from "./workspace";

/** The current language's icon in the header-badge style. */
function LanguageBadge() {
  const { lang } = usePlayground();
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-background">
      <LanguageIcon
        icon={lang.icon}
        monogram={lang.monogram}
        color={lang.color}
        className="size-3.5 text-[8px]"
      />
    </span>
  );
}

/**
 * Language switcher at the start of the workspace. Like the Shortcuts strip:
 * starts closed as a rail and opens on click into the same card as every
 * other panel (not resizable). Picking a language switches to it and closes the
 * strip; X or Escape close it too.
 *
 * With every workspace panel closed it is the only thing open, taking the
 * whole width; opening any panel sends it back to its rail.
 */
export function LanguagesPanel() {
  const { state, lang } = usePlayground();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const workspace = useWorkspace();
  const allClosed = PANELS.every((p) => !workspace.isOpen(p.id));
  const shown = open || allClosed;

  // Leaving the "everything closed" state (a panel was opened) closes this.
  const wasAllClosed = useRef(allClosed);
  useEffect(() => {
    if (wasAllClosed.current && !allClosed) setOpen(false);
    wasAllClosed.current = allClosed;
  }, [allClosed]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!shown) {
    return (
      <PanelRail
        railId="languages"
        badge={<LanguageBadge />}
        label={lang.name}
        onOpen={() => setOpen(true)}
      />
    );
  }

  function choose(target: LanguageDef) {
    setOpen(false);
    if (target.slug === lang.slug) {
      // Nothing else open: bring the usual panels back for this language.
      if (allClosed)
        for (const id of ["files", "editor", "output"] as const) workspace.open(id);
      return;
    }
    const modified = state.files.some(
      (f) => lang.starter.find((s) => s.path === f.path)?.content !== f.content,
    );
    // The work stays as a local draft (lib/drafts), so switching only needs
    // a confirmation when this browser can't keep drafts.
    if (
      (modified || state.playgroundId) &&
      !draftsAvailable() &&
      !window.confirm(
        `Switch to ${target.name}? This browser can't keep a draft, so unsaved changes here will be lost.`,
      )
    ) {
      return;
    }
    router.push(`/${target.slug}/`);
  }

  return (
    <aside
      id="languages-panel"
      aria-label="Languages"
      data-languages-panel
      data-full={allClosed || undefined}
      className={cn(
        // Same card as every other panel.
        "mr-1.5 flex h-full shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-panel",
        allClosed ? "min-w-[23rem] grow" : "w-[23rem]",
      )}
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-2 pl-3">
        <LanguageBadge />
        <span className="text-xs font-semibold text-foreground">Languages</span>
        <span className="flex-1" />
        {/* Nothing to go back to while every panel is closed. */}
        {!allClosed && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Close Languages"
            aria-label="Close Languages panel"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <ul
        className={cn(
          "grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto p-3",
          // Full width: as many columns as fit, in a centred column.
          allClosed
            ? "mx-auto w-full max-w-5xl grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] content-start py-6"
            : "grid-cols-3",
        )}
      >
        {LANGUAGES.map((l) => {
          const active = l.slug === lang.slug;
          return (
            <li key={l.slug}>
              {/* Card chrome (border, editor surface, shadow) appears on hover. */}
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                title={l.name}
                onClick={() => choose(l)}
                className={cn(
                  "flex h-full w-full flex-col items-center gap-2 rounded-xl border px-2 pt-3.5 pb-3 text-center outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/40 bg-primary/10"
                    : "border-transparent hover:-translate-y-px hover:border-border hover:bg-editor hover:shadow-panel",
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-background">
                  <LanguageIcon
                    icon={l.icon}
                    monogram={l.monogram}
                    color={l.color}
                    className="size-5 text-[10px]"
                  />
                </span>
                <span className="w-full">
                  <span className="block text-[12px] leading-tight font-medium text-foreground">
                    {l.name}
                  </span>
                  {LANGUAGE_BLURBS[l.slug] && (
                    <span className="mt-0.5 block text-[10px] leading-tight text-muted-foreground">
                      {LANGUAGE_BLURBS[l.slug].runtime}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
