"use client";

import { LayoutGrid } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { LANGUAGE_BLURBS } from "@/components/landing/content";
import { usePlayground } from "@/context/playground-context";
import { LANGUAGES, type LanguageDef } from "@/lib/languages";
import { cn } from "@/lib/utils";

/* Open/closed state shared by the top-bar button and the strip itself. */

interface LanguagePanelValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const LanguagePanelContext = createContext<LanguagePanelValue | null>(null);

export function LanguagePanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  // Escape closes the list.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <LanguagePanelContext value={{ open, setOpen }}>{children}</LanguagePanelContext>
  );
}

export function useLanguagePanel() {
  const ctx = useContext(LanguagePanelContext);
  if (!ctx)
    throw new Error("useLanguagePanel must be used within a LanguagePanelProvider");
  return ctx;
}

/** The first top-bar button: the current language's icon; toggles the list. */
export function LanguageButton() {
  const { lang } = usePlayground();
  const { open, setOpen } = useLanguagePanel();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="languages-panel"
      title={`Language: ${lang.name}`}
      aria-label={`Language: ${lang.name}. Change language`}
      onClick={() => setOpen(!open)}
      // Just the icon with a soft shadow — no card around it.
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg text-foreground outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring",
        open && "scale-110",
      )}
    >
      <LanguageIcon
        icon={lang.icon}
        monogram={lang.monogram}
        color={lang.color}
        className="size-6 text-[11px] drop-shadow-[0_1px_2px_rgb(0_0_0/0.25)]"
      />
    </button>
  );
}

/**
 * Language list shown at the start of the workspace while open. Like the
 * shortcuts strip it isn't a panel: no border, no background, not resizable
 * and not in the panel toggles. Choosing a language closes it.
 */
export function LanguagesPanel() {
  const { state, lang } = usePlayground();
  const { open, setOpen } = useLanguagePanel();
  const router = useRouter();
  if (!open) return null;

  function choose(target: LanguageDef) {
    setOpen(false);
    if (target.slug === lang.slug) return;
    const modified = state.files.some(
      (f) => lang.starter.find((s) => s.path === f.path)?.content !== f.content,
    );
    if (
      (modified || state.playgroundId) &&
      !window.confirm(
        `Switch to ${target.name}? This opens a new ${target.name} project.`,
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
      className="flex h-full w-[23rem] shrink-0 flex-col pr-2"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-1">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/12 text-primary">
          <LayoutGrid className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">Languages</span>
      </div>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto pt-1 pb-4">
        {LANGUAGES.map((l) => {
          const active = l.slug === lang.slug;
          return (
            <li key={l.slug}>
              {/* Card chrome (border, surface, shadow) appears on hover. */}
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                title={l.name}
                onClick={() => choose(l)}
                className={cn(
                  "flex h-full w-full flex-col items-center gap-2 rounded-xl border px-2 pt-3.5 pb-3 text-center outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/40 bg-primary/10"
                    : "border-transparent hover:-translate-y-px hover:border-border hover:bg-panel hover:shadow-panel",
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
