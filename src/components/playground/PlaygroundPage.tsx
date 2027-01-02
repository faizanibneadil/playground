import { Codicon } from "@/components/icons/Codicon";
import { PlaygroundProvider } from "@/context/playground-context";
import type { LanguageSeo } from "@/lib/language-seo";
import { Playground } from "./Playground";

/**
 * A language's whole page. The introduction and FAQ are server-rendered into
 * a native popover (opened from Settings): search engines find them in the
 * static page, and they take no room on screen.
 */
export function PlaygroundPage({
  language,
  seo,
  jsonLd,
}: {
  language: string;
  seo: LanguageSeo;
  jsonLd: object;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static build-time JSON, no user input.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <PlaygroundProvider key={language} language={language}>
        <Playground />
      </PlaygroundProvider>
      <article
        id="about"
        popover="auto"
        className="m-auto max-h-[80dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-popover p-6 text-sm leading-relaxed text-popover-foreground shadow-pop backdrop:bg-scrim"
      >
        <button
          type="button"
          popoverTarget="about"
          popoverTargetAction="hide"
          aria-label="Close"
          className="float-right -mt-2 -mr-2 flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Codicon name="close" />
        </button>
        <h1 className="text-lg font-semibold tracking-tight">{seo.h1}</h1>
        <p className="mt-2 text-muted-foreground">{seo.intro}</p>
        <h2 className="mt-5 font-semibold">Frequently asked questions</h2>
        <dl className="mt-2 space-y-3">
          {seo.faq.map((item) => (
            <div key={item.q}>
              <dt className="font-medium">{item.q}</dt>
              <dd className="text-muted-foreground">{item.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-xs text-muted-foreground">
          Icons:{" "}
          <a
            href="https://github.com/microsoft/vscode-codicons"
            className="text-link hover:underline"
          >
            Codicons
          </a>{" "}
          by Microsoft,{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            className="text-link hover:underline"
          >
            CC BY 4.0
          </a>
          .
        </p>
      </article>
    </>
  );
}
