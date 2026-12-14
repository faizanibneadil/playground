import type { Metadata } from "next";

/** Where /templates/ goes: templates open in the playground, picked from its
 * Languages & templates panel. */
const DEFAULT_TEMPLATE_PATH = "/templates/react/";

export const metadata: Metadata = {
  title: "Vite templates",
  alternates: { canonical: DEFAULT_TEMPLATE_PATH },
  robots: { index: false },
};

/**
 * /templates — no separate listing: the templates are in the playground's
 * Languages & templates panel. Old links land on the React template.
 */
export default function TemplatesPage() {
  return (
    <>
      <meta httpEquiv="refresh" content={`0; url=${DEFAULT_TEMPLATE_PATH}`} />
      <p className="p-6 text-sm text-muted-foreground">
        Templates now open in the playground.{" "}
        <a className="text-primary underline" href={DEFAULT_TEMPLATE_PATH}>
          Open the React template
        </a>
        .
      </p>
    </>
  );
}
