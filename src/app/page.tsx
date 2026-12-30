import type { Metadata } from "next";
import { DESCRIPTION, FAQ, SITE_NAME } from "@/components/landing/content";
import { PlaygroundPage } from "@/components/playground/PlaygroundPage";
import { LANGUAGE_SEO } from "@/lib/language-seo";
import { LANGUAGES } from "@/lib/languages";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Structured data for search engines, built from the same copy the page shows.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Any (runs in the browser)",
      browserRequirements: "Requires JavaScript and WebAssembly",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: LANGUAGES.map((l) => `${l.name} playground`),
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ],
};

/** "/" opens the HTML editor straight away. Old links with ?playgroundId or
 * ?shortURL land here too, and move to their own language once loaded. */
export default function Home() {
  return (
    <PlaygroundPage
      language="html"
      seo={{ ...LANGUAGE_SEO.html, h1: SITE_NAME, intro: DESCRIPTION, faq: FAQ }}
      jsonLd={JSON_LD}
    />
  );
}
