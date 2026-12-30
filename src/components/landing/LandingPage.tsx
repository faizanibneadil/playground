import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Code2,
  Cpu,
  FolderTree,
  LayoutPanelLeft,
  type LucideIcon,
  MonitorPlay,
  Share2,
  ShieldCheck,
  SunMoon,
  Zap,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { BrandMark } from "@/components/playground/BrandMark";
import { LANGUAGES } from "@/lib/languages";
import { cn } from "@/lib/utils";
import {
  DESCRIPTION,
  FAQ,
  FEATURES,
  LANGUAGE_BLURBS,
  SHORTCUTS,
  SITE_NAME,
  STEPS,
} from "./content";
import { LandingTopBar } from "./LandingTopBar";
import { LegacyLinkRedirect } from "./LegacyLinkRedirect";

const FEATURE_ICONS: LucideIcon[] = [
  Cpu,
  MonitorPlay,
  Code2,
  FolderTree,
  BookOpen,
  Share2,
  LayoutPanelLeft,
  SunMoon,
];

const BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring";

/** Initial state: no language selected and no panels — the top bar plus this page. */
export function LandingPage() {
  return (
    <div className="flex h-dvh flex-col bg-background">
      <LegacyLinkRedirect />
      <LandingTopBar />
      <main className="landing min-h-0 flex-1 overflow-y-auto">
        <Hero />
        <Languages />
        <Features />
        <HowItWorks />
        <Shortcuts />
        <Faq />
        <FinalCta />
        <Footer />
      </main>
    </div>
  );
}

function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "mx-auto w-full max-w-6xl scroll-mt-4 px-4 py-16 sm:px-6 sm:py-24",
        className,
      )}
    >
      <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
        <p className="mb-3 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
          {eyebrow}
        </p>
        <h2
          id={`${id}-title`}
          className="text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-4xl"
        >
          {title}
        </h2>
        {intro && (
          <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">
            {intro}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">
      <div aria-hidden className="landing-glow pointer-events-none absolute inset-0" />
      <div aria-hidden className="landing-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pt-14 pb-16 text-center sm:px-6 sm:pt-24 sm:pb-24">
        <p className="mb-6 inline-flex items-center gap-2 rounded-4xl border border-border bg-panel/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur">
          <ShieldCheck className="size-3.5 text-success" />
          Runs 100% in your browser — no sign-up
        </p>
        <h1
          id="hero-title"
          className="max-w-4xl text-4xl leading-[1.08] font-semibold tracking-tight text-foreground text-balance sm:text-6xl"
        >
          Write, run and share code{" "}
          <span className="bg-clip-text text-transparent [background-image:var(--brand-gradient)]">
            right in your browser
          </span>
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
          {DESCRIPTION}
        </p>
        <div className="mt-9 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/html/"
            className={cn(
              BUTTON,
              "w-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:-translate-y-px hover:bg-primary/90 sm:w-auto",
            )}
          >
            Start coding
            <ArrowRight className="size-4" />
          </Link>
          <a
            href="#languages"
            className={cn(
              BUTTON,
              "w-full border border-border bg-panel text-foreground shadow-xs hover:bg-accent sm:w-auto",
            )}
          >
            Choose a language
          </a>
        </div>
        <ul className="mt-10 flex flex-wrap items-center justify-center gap-2">
          {LANGUAGES.map((l) => (
            <li key={l.slug}>
              <Link
                href={`/${l.slug}/`}
                className="flex items-center gap-2 rounded-4xl border border-border bg-panel/80 px-3 py-1.5 text-xs font-medium text-foreground shadow-xs backdrop-blur transition-colors hover:bg-accent"
              >
                <LanguageIcon icon={l.icon} monogram={l.monogram} color={l.color} />
                {l.name}
              </Link>
            </li>
          ))}
        </ul>
        <HeroMock />
      </div>
    </section>
  );
}

/** A static illustration of the workspace: editor | preview with the console below. */
function HeroMock() {
  const code: ReactNode[] = [
    <>
      <span className="text-css-accent">import</span> {"{ useState }"}{" "}
      <span className="text-css-accent">from</span>{" "}
      <span className="text-success">"react"</span>
      {";"}
    </>,
    "",
    <>
      <span className="text-css-accent">export default function</span>{" "}
      <span className="text-js-accent">App</span>() {"{"}
    </>,
    <>
      {"  "}
      <span className="text-css-accent">const</span> [count, setCount] ={" "}
      <span className="text-js-accent">useState</span>(
      <span className="text-html-accent">0</span>);
    </>,
    <>
      {"  "}
      <span className="text-css-accent">return</span> (
    </>,
    <>
      {"    "}&lt;<span className="text-html-accent">button</span>{" "}
      <span className="text-js-accent">onClick</span>={"{() => setCount(count + 1)}"}&gt;
    </>,
    "      Clicked {count} times",
    <>
      {"    "}&lt;/<span className="text-html-accent">button</span>&gt;
    </>,
    "  );",
    "}",
  ];

  return (
    <div className="relative mt-14 w-full max-w-5xl sm:mt-20" aria-hidden>
      <div className="absolute -inset-x-6 -inset-y-4 rounded-[2rem] bg-primary/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-background p-2 text-left shadow-2xl shadow-black/10">
        <div className="flex items-center gap-2 px-1 pb-2">
          <span className="flex size-7 items-center justify-center rounded-lg border border-border bg-panel">
            <LanguageIcon icon="React" monogram="R" color="" className="size-3.5" />
          </span>
          <span className="rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-[11px] text-foreground">
            App.jsx
          </span>
          <span className="flex-1" />
          <span className="hidden gap-1 sm:flex">
            {["bg-html-accent", "bg-js-accent", "bg-success"].map((c) => (
              <span key={c} className={cn("size-2.5 rounded-full opacity-70", c)} />
            ))}
          </span>
        </div>
        <div className="grid gap-2 md:grid-cols-[1.25fr_1fr]">
          <div className="rounded-xl border border-border bg-editor shadow-panel">
            <div className="border-b border-border px-3 py-2 font-mono text-[11px] text-muted-foreground">
              src › <span className="text-foreground">App.jsx</span>
            </div>
            <pre className="overflow-hidden px-3 py-3 font-mono text-[11.5px] leading-[1.7] text-foreground sm:text-[12.5px]">
              {code.map((line, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static illustration.
                <div key={i} className="flex gap-4 whitespace-pre">
                  <span className="w-4 shrink-0 text-right text-muted-foreground/50 select-none">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </div>
              ))}
            </pre>
          </div>
          <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-panel">
            <div className="flex items-center gap-1.5 border-b border-border px-2 py-1.5 text-[11px]">
              <span className="rounded-md px-2 py-1 text-muted-foreground">Preview</span>
              <span className="rounded-md border border-border bg-editor px-2 py-1 text-foreground">
                Console
              </span>
              <span className="flex-1" />
              <span className="flex items-center gap-1 px-1.5 text-primary">
                <Zap className="size-3 fill-current" /> Live
              </span>
            </div>
            <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-3 bg-white p-6">
              <span className="rounded-lg bg-[#ea580c] px-4 py-2 text-sm font-medium text-white shadow">
                Clicked 3 times
              </span>
            </div>
            <div className="h-1.5 border-y border-border bg-panel" />
            <div className="space-y-1 bg-editor px-3 py-2.5 font-mono text-[11px]">
              <p className="text-foreground">› render App</p>
              <p className="text-foreground">› count → 3</p>
              <p className="rounded bg-warning/10 px-1 text-warning">
                ⚠ count is above 2
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sections                                                            */
/* ------------------------------------------------------------------ */

function Languages() {
  return (
    <Section
      id="languages"
      eyebrow="Languages"
      title="Six languages, one playground"
      intro="Each language opens a ready-to-run starter project with its own runtime. Pick one — you can switch any time from the languages sidebar on the left of the workspace."
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LANGUAGES.map((l) => {
          const info = LANGUAGE_BLURBS[l.slug];
          return (
            <li key={l.slug}>
              <Link
                href={`/${l.slug}/`}
                className="group flex h-full flex-col rounded-2xl border border-border bg-panel p-5 shadow-panel outline-none transition-all hover:-translate-y-0.5 hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-background">
                    <LanguageIcon
                      icon={l.icon}
                      monogram={l.monogram}
                      color={l.color}
                      className="size-6 text-[11px]"
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-foreground">{l.name}</h3>
                    {info && (
                      <p className="text-xs text-muted-foreground">{info.runtime}</p>
                    )}
                  </div>
                </div>
                {info && (
                  <p className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">
                    {info.blurb}
                  </p>
                )}
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                  Open {l.name.split(" ")[0]} playground
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Features() {
  return (
    <div className="border-y border-border bg-panel/50">
      <Section
        id="features"
        eyebrow="Features"
        title="Everything you need to learn, build and teach"
        intro="A professional editor, real language runtimes and a flexible workspace — without installing anything or creating an account."
      >
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => {
            const Icon = FEATURE_ICONS[i] ?? Code2;
            return (
              <li
                key={f.title}
                className="flex flex-col rounded-2xl border border-border bg-background p-5 shadow-panel"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold text-foreground">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {f.body}
                </p>
                <ul className="mt-4 space-y-2 border-t border-border pt-4">
                  {f.points.map((pt) => (
                    <li
                      key={pt}
                      className="flex gap-2 text-[13px] leading-snug text-muted-foreground"
                    >
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                      {pt}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}

function HowItWorks() {
  return (
    <Section
      id="how-it-works"
      eyebrow="How it works"
      title="From idea to shareable link in seconds"
    >
      <ol className="grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="relative rounded-2xl border border-border bg-panel p-6 shadow-panel"
          >
            <span className="flex size-9 items-center justify-center rounded-lg font-mono text-sm font-bold text-primary-foreground [background-image:var(--brand-gradient)]">
              {i + 1}
            </span>
            <h3 className="mt-4 text-lg font-semibold text-foreground">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Shortcuts() {
  return (
    <Section
      id="shortcuts"
      eyebrow="Keyboard first"
      title="Shortcuts that feel like home"
      intro="The same muscle memory you use in VS Code works here."
      className="pt-0 sm:pt-0"
    >
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-border bg-panel shadow-panel">
        <dl className="divide-y divide-border">
          {SHORTCUTS.map((s) => (
            <div
              key={s.action}
              className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <dt className="text-sm text-foreground">{s.action}</dt>
              <dd className="flex flex-wrap items-center gap-1">
                {s.keys.map((k, i) => (
                  <span key={k} className="flex items-center gap-1">
                    {i > 0 && <span className="text-xs text-muted-foreground">+</span>}
                    <kbd className="rounded-md border border-border border-b-2 bg-background px-2 py-0.5 font-mono text-[11px] text-foreground">
                      {k}
                    </kbd>
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}

function Faq() {
  return (
    <div className="border-t border-border bg-panel/50">
      <Section id="faq" eyebrow="FAQ" title="Frequently asked questions">
        <div className="mx-auto max-w-3xl space-y-3">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-border bg-background shadow-xs open:shadow-panel"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <h3 className="text-[15px]">{item.q}</h3>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </Section>
    </div>
  );
}

function FinalCta() {
  return (
    <section
      className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24"
      aria-labelledby="cta-title"
    >
      <div className="relative overflow-hidden rounded-3xl border border-border bg-panel px-6 py-14 text-center shadow-panel sm:px-12">
        <div
          aria-hidden
          className="landing-glow pointer-events-none absolute inset-0 opacity-80"
        />
        <div className="relative">
          <h2
            id="cta-title"
            className="text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-4xl"
          >
            Your next idea is one click away
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            No account, no install, no waiting. Open a playground and start typing.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/html/"
              className={cn(
                BUTTON,
                "w-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:bg-primary/90 sm:w-auto",
              )}
            >
              Open the HTML playground
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/python/"
              className={cn(
                BUTTON,
                "w-full border border-border bg-background text-foreground hover:bg-accent sm:w-auto",
              )}
            >
              Try Python
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <BrandMark />
          <span className="font-semibold text-foreground">{SITE_NAME}</span>
        </div>
        <nav
          aria-label="Languages"
          className="flex flex-wrap justify-center gap-x-4 gap-y-1"
        >
          {LANGUAGES.map((l) => (
            <Link key={l.slug} href={`/${l.slug}/`} className="hover:text-foreground">
              {l.name}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
