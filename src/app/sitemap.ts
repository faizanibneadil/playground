import type { MetadataRoute } from "next";
import { LANGUAGES } from "@/lib/languages";
import { SITE_URL } from "@/lib/site";
import { TEMPLATES } from "@/lib/templates";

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
    {
      url: `${SITE_URL}/templates/`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...TEMPLATES.map((t) => ({
      url: `${SITE_URL}/templates/${t.slug}/`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
