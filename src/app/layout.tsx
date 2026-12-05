import type { Metadata, Viewport } from "next";

// Self-hosted UI font (no external Google Fonts network call at build or
// runtime). The code editor uses VS Code's default macOS editor font
// (Menlo); off macOS it falls back to DejaVu Sans Mono — the open-source
// font Menlo is derived from — self-hosted below, so the editor looks the
// same everywhere.
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
// Inter is one of the Theory note fonts (lib/theory-fonts).
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/dejavu-mono/400.css";
import "@fontsource/dejavu-mono/700.css";

// Fonts used by the Theory notes (BlockNote) — see
// TheoryPanel and globals.css. Self-hosted via @fontsource rather than next/font/google
// for the same reason as Inter above: builds shouldn't depend on being
// able to reach Google's font CDN.
import "@fontsource/oxanium/600.css";
import "@fontsource/oxanium/700.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";

import "@/styles/globals.css";
import { KEYWORDS, META_DESCRIPTION, SITE_NAME } from "@/components/landing/content";
import { ThemeProvider } from "@/context/theme-context";
import { SITE_URL } from "@/lib/site";
import { THEME_INIT_SCRIPT } from "@/lib/theme-init-script";
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";

const inter = Inter({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Online Code Editor & Compiler`,
    template: `%s · ${SITE_NAME}`,
  },
  description: META_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: KEYWORDS,
  category: "technology",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    title: `${SITE_NAME} — Online Code Editor & Compiler`,
    description: META_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — Online Code Editor & Compiler`,
    description: META_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={cn("font-sans", inter.variable)}>
      <head>
        {/* Sets the light/dark class before paint to avoid a theme flash. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static build-time constant, no user input ever reaches it. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased h-full overflow-hidden" suppressHydrationWarning>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
