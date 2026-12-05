import { ArrowRight, Boxes } from "lucide-react";
import type { Metadata } from "next";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { LandingTopBar } from "@/components/landing/LandingTopBar";
import { TEMPLATE_GROUPS, TEMPLATES } from "@/lib/templates";
import { cn } from "@/lib/utils";

const TITLE = "Vite templates";
const DESCRIPTION =
  "Start from an official Vite template — vanilla, React, Vue, Svelte, Preact, Solid, Lit or Qwik, in JavaScript or TypeScript — and run a real Vite dev server in your browser with Wasmer.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/templates/" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/templates/" },
};

const VARIANT =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground outline-none transition-colors hover:border-primary/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";

/** /templates — every Vite starter, grouped by framework. */
export default function TemplatesPage() {
  return (
    <div className="flex h-dvh flex-col bg-background">
      <LandingTopBar />
      <main className="landing min-h-0 flex-1 overflow-y-auto">
        <section
          aria-labelledby="templates-title"
          className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16"
        >
          <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
            <p className="mb-3 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
              <Boxes className="size-3.5" />
              {TEMPLATES.length} templates · powered by Wasmer
            </p>
            <h1
              id="templates-title"
              className="text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-4xl"
            >
              {TITLE}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">
              {DESCRIPTION}
            </p>
          </div>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TEMPLATE_GROUPS.map((group) => (
              <li
                key={group.key}
                className="flex flex-col rounded-2xl border border-border bg-panel p-5 shadow-panel"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-background">
                    <LanguageIcon
                      icon={group.icon}
                      monogram={group.name.slice(0, 2)}
                      color={group.color}
                      className="size-6 text-[11px]"
                    />
                  </span>
                  <h2 className="font-semibold text-foreground">{group.name}</h2>
                </div>
                <p className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {group.description}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {group.templates.map((t) => (
                    // A full page load (not a client-side navigation): the
                    // template page needs its own cross-origin isolation
                    // headers for Wasmer's SharedArrayBuffer.
                    <a
                      key={t.slug}
                      href={`/templates/${t.slug}/`}
                      aria-label={`${t.name} (${t.language}) template`}
                      className={cn(VARIANT, "group")}
                    >
                      <LanguageIcon
                        icon={t.language === "TypeScript" ? "Typescript" : "Javascript"}
                        monogram={t.language === "TypeScript" ? "TS" : "JS"}
                        color=""
                        className="size-3.5"
                      />
                      {t.language}
                      <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
