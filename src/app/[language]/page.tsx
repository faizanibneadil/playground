import type { Metadata } from "next";
import { Suspense } from "react";
import { Playground } from "@/components/playground/Playground";
import { PlaygroundProvider } from "@/context/playground-context";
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
  return {
    title: `${lang.name} Playground — online editor & compiler`,
    description: `Write, run and share ${lang.name} code online.`,
  };
}

export default async function LanguagePage({
  params,
}: {
  params: Promise<{ language: string }>;
}) {
  const { language } = await params;
  return (
    <Suspense fallback={null}>
      <PlaygroundProvider key={language} language={getLanguage(language).slug}>
        <Playground />
      </PlaygroundProvider>
    </Suspense>
  );
}
