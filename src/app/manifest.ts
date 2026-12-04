import type { MetadataRoute } from "next";
import { META_DESCRIPTION, SITE_NAME } from "@/components/landing/content";

export const dynamic = "force-static";

/** Web app manifest: lets browsers install the playground and gives it a
 * proper name, icon and colours on phones. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "Playground",
    description: META_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1447e6",
    categories: ["developer", "education", "productivity"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
