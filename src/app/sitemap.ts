import type { MetadataRoute } from "next";
import { LANGUAGES } from "@/lib/languages";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  // The site is a static export: every page changes when it is rebuilt.
  const lastModified = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    ...LANGUAGES.map((l) => ({
      url: `${SITE_URL}/${l.slug}/`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
