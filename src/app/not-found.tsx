import type { Metadata } from "next";
import Link from "next/link";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { LandingTopBar } from "@/components/landing/LandingTopBar";
import { LANGUAGES } from "@/lib/languages";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** Branded 404: the site's top bar and theme, and a way back to coding. */
export default function NotFound() {
  return (
    <div className="flex h-dvh flex-col overflow-auto bg-background text-foreground">
      <LandingTopBar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
        <p className="font-mono text-sm font-semibold text-primary">404</p>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            This page doesn&apos;t exist
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The link may be mistyped or out of date. Pick a playground to start coding, or
            go back to the home page.
          </p>
        </div>
        <nav
          aria-label="Playgrounds"
          className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {LANGUAGES.map((l) => (
            <Link
              key={l.slug}
              href={`/${l.slug}/`}
              className="flex items-center gap-2.5 rounded-xl border border-border bg-panel px-3 py-2.5 text-left text-sm font-medium shadow-xs transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <LanguageIcon icon={l.icon} monogram={l.monogram} color={l.color} />
              {l.name}
            </Link>
          ))}
        </nav>
        <Link
          href="/"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          Go to the home page
        </Link>
      </main>
    </div>
  );
}
