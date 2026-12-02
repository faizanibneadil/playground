import type { Metadata } from "next";
import { Suspense } from "react";
import { LANGUAGE_BLURBS } from "@/components/landing/content";
import { LanguageStatusBar } from "@/components/playground/LanguageStatusBar";
import { Playground } from "@/components/playground/Playground";
import { PlaygroundProvider } from "@/context/playground-context";
import { LANGUAGE_SEO } from "@/lib/language-seo";
import { getLanguage, LANGUAGES } from "@/lib/languages";

// Only the known languages exist — every one is pre-rendered for the static export.
export const dynamicParams = false;

export function generateStaticParams() {
  return LANGUAGES.map((l) => ({ language: l.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ language: string }>;
}): Promise<Metadata> {
  const { language } = await params;
  const lang = getLanguage(language);
  const info = LANGUAGE_BLURBS[lang.slug];
  const title = `${lang.name} Playground — Online Editor & Compiler`;
  const description = `Write, run and share ${lang.name} code online, free and right in your browser.${info ? ` ${info.blurb}` : ""}`;
  const url = `/${lang.slug}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    twitter: { title, description },
  };
}

export default async function LanguagePage({
  params,
}: {
  params: Promise<{ language: string }>;
}) {
  const { language } = await params;
  const lang = getLanguage(language);
  return (
    <div className="flex h-dvh flex-col">
      <div className="min-h-0 flex-1">
        <Suspense fallback={null}>
          <PlaygroundProvider key={language} language={lang.slug}>
            <Playground />
          </PlaygroundProvider>
        </Suspense>
      </div>
      {/* Server-rendered: the page's H1, intro and FAQ are in the static HTML. */}
      <LanguageStatusBar seo={LANGUAGE_SEO[lang.slug]} />
    </div>
  );
}
