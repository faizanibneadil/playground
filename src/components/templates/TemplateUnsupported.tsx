"use client";

import { ArrowRight, Check, Copy, FlaskConical, Info, MonitorX } from "lucide-react";
import { useEffect, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { buttonVariants } from "@/components/ui/button";
import { getLanguage, type LanguageDef } from "@/lib/languages";
import type { TemplateDef } from "@/lib/templates";
import type { TemplateSupportProblem } from "@/lib/wasmer/support";

/** Seconds before the page switches to the closest playground by itself. */
const AUTO_SWITCH_SECONDS = 15;

/** Chromium's flag for WebAssembly features that are still behind a flag
 * (exnref among them in Chrome 128). Web pages can't link to it. */
const WASM_FLAG = "enable-experimental-webassembly-features";

/**
 * The flags page of this browser when it's Chromium-based (Chrome, Edge,
 * Brave, Opera…), whose "Experimental WebAssembly" flag turns exnref on.
 * `null` for other engines.
 */
function chromiumFlagsUrl(): string | null {
  const ua = navigator.userAgent;
  if (!/Chrome\/|Chromium\//.test(ua) || /Firefox\//.test(ua)) return null;
  const scheme = /Edg\//.test(ua)
    ? "edge"
    : /OPR\//.test(ua)
      ? "opera"
      : "brave" in navigator
        ? "brave"
        : "chrome";
  return `${scheme}://flags/#${WASM_FLAG}`;
}

const PROBLEM_TEXT: Record<TemplateSupportProblem, string> = {
  exnref:
    "Templates run a real Vite dev server with Node.js inside your browser. That needs a WebAssembly feature (exception handling with exnref) which this browser version doesn't have.",
  webassembly:
    "Templates run a real Vite dev server with Node.js inside your browser, and that needs WebAssembly, which isn't available here.",
  workers:
    "Templates run a real Vite dev server with Node.js inside your browser, and that needs Web Workers, which aren't available here.",
  isolation:
    "Templates run a real Vite dev server with Node.js inside your browser, and that needs a cross-origin isolated page (SharedArrayBuffer), which this browser didn't allow.",
};

/** The language playground closest to a template, for browsers that can't run it. */
function alternativesFor(template: TemplateDef): LanguageDef[] {
  const primary =
    template.framework === "react" || template.framework === "preact"
      ? "react"
      : template.framework === "vanilla" && template.language === "TypeScript"
        ? "typescript"
        : "html";
  const rest = ["html", "react", "javascript", "typescript"].filter((s) => s !== primary);
  return [primary, ...rest].map((slug) => getLanguage(slug));
}

/**
 * Shown in the template playground's Preview panel when the browser can't
 * run the template sandbox: says why, and moves the visitor to the closest language
 * playground (which runs in every browser) unless they choose to stay.
 */
// Plain links (full loads): they leave this cross-origin isolated page.
export function TemplateUnsupported({
  template,
  problem,
}: {
  template: TemplateDef;
  problem: TemplateSupportProblem;
}) {
  const [primary, ...others] = alternativesFor(template);
  const primaryHref = `/${primary.slug}/`;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(AUTO_SWITCH_SECONDS);
  const [flagsUrl, setFlagsUrl] = useState<string | null>(null);
  useEffect(() => {
    if (problem === "exnref") setFlagsUrl(chromiumFlagsUrl());
  }, [problem]);
  // Anyone reading or using the page stays; only an idle visitor is moved on.
  const stay = () => setSecondsLeft(null);

  // Any interaction anywhere on the page (scrolling the alert to read it,
  // typing in the editor, clicking a panel) cancels the automatic switch.
  const counting = secondsLeft !== null;
  useEffect(() => {
    if (!counting) return;
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    const onInteract = () => setSecondsLeft(null);
    const options = { capture: true, passive: true } as const;
    for (const type of events) window.addEventListener(type, onInteract, options);
    return () => {
      for (const type of events) window.removeEventListener(type, onInteract, options);
    };
  }, [counting]);

  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) {
      // A full load: leaves this cross-origin isolated page behind.
      window.location.assign(primaryHref);
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, primaryHref]);

  return (
    <div className="flex min-h-full p-3">
      <section
        role="alert"
        aria-labelledby="template-unsupported-title"
        className="m-auto w-full max-w-xl rounded-xl border border-border bg-background p-5"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-warning/30 bg-warning/10 text-warning">
            <MonitorX className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="template-unsupported-title" className="text-base font-semibold">
              {flagsUrl
                ? `The ${template.name} template needs one browser setting`
                : `The ${template.name} template can't run in this browser`}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {PROBLEM_TEXT[problem]}
            </p>
          </div>
        </div>

        {flagsUrl && <FlagSteps flagsUrl={flagsUrl} onUse={stay} />}

        <div className="mt-4 rounded-lg border border-border bg-background p-4">
          <p className="text-sm font-medium">
            Or keep coding in the {primary.name} playground
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            It runs right here in your browser, with a live preview, no install needed.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a href={primaryHref} className={buttonVariants({ size: "lg" })}>
              <LanguageIcon
                icon={primary.icon}
                monogram={primary.monogram}
                color={primary.color}
                className="size-4"
              />
              Open {primary.name} playground
              <ArrowRight className="size-4" />
            </a>
            {secondsLeft !== null && (
              <button
                type="button"
                onClick={stay}
                className={buttonVariants({ variant: "ghost", size: "lg" })}
              >
                Stay on this page
              </button>
            )}
          </div>
          {secondsLeft !== null && (
            <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
              Switching automatically in {secondsLeft}s…
            </p>
          )}
        </div>

        <div className="mt-4">
          <p className="text-xs font-medium text-muted-foreground">Other playgrounds</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {others.map((lang) => (
              <a
                key={lang.slug}
                href={`/${lang.slug}/`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <LanguageIcon
                  icon={lang.icon}
                  monogram={lang.monogram}
                  color={lang.color}
                  className="size-3.5"
                />
                {lang.name}
              </a>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <p>
            To use templates, open this page in an up-to-date browser: Chrome or Edge
            137+, Firefox 131+ or Safari 18.4+. On an older Mac that can't update Chrome,
            the latest Firefox works.
          </p>
        </div>
      </section>
    </div>
  );
}

/** How to turn exnref on in a Chromium browser that has it behind a flag. */
function FlagSteps({ flagsUrl, onUse }: { flagsUrl: string; onUse: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    onUse();
    try {
      await navigator.clipboard.writeText(flagsUrl);
      setCopied(true);
    } catch {
      // No clipboard access: the address stays selectable on screen.
    }
  }

  return (
    <div className="mt-5 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <FlaskConical className="size-4 text-primary" />
        Make templates work in this browser
      </p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-muted-foreground">
        <li>
          Copy this address and paste it into a new tab&apos;s address bar (browsers
          don&apos;t let websites open it for you):
          <div className="mt-1.5 flex items-center gap-1.5">
            <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground select-all">
              {flagsUrl}
            </code>
            <button
              type="button"
              onClick={copy}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </li>
        <li>
          Set{" "}
          <span className="font-medium text-foreground">Experimental WebAssembly</span> to{" "}
          <span className="font-medium text-foreground">Enabled</span>.
        </li>
        <li>
          Click <span className="font-medium text-foreground">Relaunch</span> at the
          bottom of the page, then come back here. The template starts by itself.
        </li>
      </ol>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        This turns on WebAssembly features your browser has but keeps off by default. You
        can switch it back to Default at any time.
      </p>
    </div>
  );
}
