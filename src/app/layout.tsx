import type { Metadata, Viewport } from "next";

// Fonts are self-hosted via @fontsource, so builds and pages never depend on
// a font CDN. Instrument Sans is the UI font, JetBrains Mono the code font.
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/instrument-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
// Inter is one of the Theory note fonts (lib/theory-fonts).
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/oxanium/600.css";
import "@fontsource/oxanium/700.css";

import "@/styles/globals.css";
import { KEYWORDS, META_DESCRIPTION, SITE_NAME } from "@/components/landing/content";
import { ThemeProvider } from "@/context/theme-context";
import { SITE_URL } from "@/lib/site";
import { THEME_INIT_SCRIPT } from "@/lib/theme-init-script";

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
  // The phone keyboard shrinks the page instead of covering the editor.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ed" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1a19" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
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
