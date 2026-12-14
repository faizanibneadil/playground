import { Info } from "lucide-react";
import type { LanguageSeo } from "@/lib/language-seo";

/**
 * Thin bar under the workspace (like an editor's status bar) with the
 * page's H1 and an "About & FAQ" popover. A server component made of plain
 * HTML (<details>), so search engines find the heading, introduction and
 * FAQ in the static page, and it works before any JavaScript has loaded.
 */
export function LanguageStatusBar({ seo }: { seo: LanguageSeo }) {
  return (
    <footer className="relative flex h-7 shrink-0 [@media(pointer:coarse)_and_(max-height:500px)]:hidden items-center gap-3 border-t border-border bg-panel px-3 text-[11px] text-muted-foreground">
      <h1 className="truncate font-medium text-foreground">{seo.h1}</h1>
      <span className="hidden truncate md:inline">
        — runs in your browser, free, no sign-up
      </span>
      <details className="group ml-auto">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded px-1.5 py-0.5 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <Info className="size-3.5" />
          About &amp; FAQ
        </summary>
        <section
          aria-label={`About the ${seo.h1}`}
          className="absolute right-2 bottom-8 z-50 max-h-[70vh] w-[min(28rem,calc(100vw-1rem))] overflow-auto rounded-xl border border-border bg-popover p-4 text-xs leading-relaxed text-popover-foreground shadow-xl"
        >
          <h2 className="mb-1.5 text-sm font-semibold">{seo.h1}</h2>
          <p className="text-muted-foreground">{seo.intro}</p>
          <h2 className="mt-3 mb-1 text-[13px] font-semibold">
            Frequently asked questions
          </h2>
          <dl className="space-y-2">
            {seo.faq.map((item) => (
              <div key={item.q}>
                <dt className="font-medium">{item.q}</dt>
                <dd className="text-muted-foreground">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </details>
    </footer>
  );
}
