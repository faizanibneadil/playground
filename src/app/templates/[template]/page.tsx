import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TemplateWorkspace } from "@/components/templates/TemplateWorkspace";
import { getTemplate, TEMPLATES } from "@/lib/templates";

// Only the known templates exist — every one is pre-rendered for the static export.
export const dynamicParams = false;

export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ template: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ template: string }>;
}): Promise<Metadata> {
  const { template } = await params;
  const t = getTemplate(template);
  if (!t) return {};
  const title = `${t.name} (${t.language}) Vite template`;
  const description = `Run the official Vite ${t.name} ${t.language} starter in your browser — a real Vite dev server inside a Wasmer sandbox. ${t.description}`;
  const url = `/templates/${t.slug}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    twitter: { title, description },
  };
}

/**
 * /templates/<slug> — one Vite template in the playground (the same one as
 * the languages), its dev server running in a Wasmer sandbox.
 */
export default async function TemplatePage({
  params,
}: {
  params: Promise<{ template: string }>;
}) {
  const { template } = await params;
  const t = getTemplate(template);
  if (!t) notFound();
  return (
    <div className="h-dvh">
      <Suspense fallback={null}>
        <TemplateWorkspace slug={t.slug} />
      </Suspense>
    </div>
  );
}
