import type { Metadata } from "next";
import { Suspense } from "react";
import { LANGUAGE_BLURBS } from "@/components/landing/content";
import { LanguageStatusBar } from "@/components/playground/LanguageStatusBar";
import { Playground } from "@/components/playground/Playground";
import { PlaygroundProvider } from "@/context/playground-context";
import { LANGUAGE_SEO } from "@/lib/language-seo";
import { getLanguage, LANGUAGES } from "@/lib/languages";
import { SITE_URL } from "@/lib/site";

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
  const seo = LANGUAGE_SEO[lang.slug];
  const url = `${SITE_URL}/${lang.slug}/`;
  // Structured data built from the same copy the status bar shows.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: seo.h1,
        url,
        description: seo.intro,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Any (runs in the browser)",
        browserRequirements: "Requires JavaScript and WebAssembly",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        isPartOf: { "@id": `${SITE_URL}/#website` },
      },
      {
        "@type": "FAQPage",
        url,
        mainEntity: seo.faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };
  return (
    <div className="flex h-dvh flex-col">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static build-time JSON, no user input.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="min-h-0 flex-1">
        <Suspense fallback={null}>
          <PlaygroundProvider key={language} language={lang.slug}>
            <Playground />
          </PlaygroundProvider>
        </Suspense>
      </div>
      {/* Server-rendered: the page's H1, intro and FAQ are in the static HTML. */}
      <LanguageStatusBar seo={seo} />
    </div>
  );
}
