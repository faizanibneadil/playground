import type { Metadata } from "next";
import { PlaygroundPage } from "@/components/playground/PlaygroundPage";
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
  const title = `${lang.name} Playground — Online Editor & Compiler`;
  const description = LANGUAGE_SEO[lang.slug].description;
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
  // Structured data built from the same copy the page shows.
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
  return <PlaygroundPage language={lang.slug} seo={seo} jsonLd={jsonLd} />;
}
