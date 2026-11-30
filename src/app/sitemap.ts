import type { MetadataRoute } from "next";
import { LANGUAGES } from "@/lib/languages";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    ...LANGUAGES.map((l) => ({
      url: `${SITE_URL}/${l.slug}/`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
