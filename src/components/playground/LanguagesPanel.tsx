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
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-panel text-foreground shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
        open && "bg-accent",
      )}
    >
      <LanguageIcon icon={lang.icon} monogram={lang.monogram} color={lang.color} />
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
      className="flex h-full w-60 shrink-0 flex-col pr-2"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 pr-2 pl-1">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/12 text-primary">
          <LayoutGrid className="size-3.5" />
        </span>
        <span className="text-xs font-semibold text-foreground">Languages</span>
      </div>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pt-1 pb-4">
        {LANGUAGES.map((l) => {
          const active = l.slug === lang.slug;
          return (
            <li key={l.slug}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => choose(l)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "bg-primary/10" : "hover:bg-accent",
                )}
              >
                <LanguageIcon
                  icon={l.icon}
                  monogram={l.monogram}
                  color={l.color}
                  className="size-5 text-[10px]"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-foreground">
                    {l.name}
                  </span>
                  {LANGUAGE_BLURBS[l.slug] && (
                    <span className="block truncate text-[11px] text-muted-foreground">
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
