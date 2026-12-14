"use client";

import { BookOpen, House, LayoutTemplate, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";

const ITEM =
  "flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

/** The playground logo at the start of every top bar. */
export function BrandBox() {
  return (
    <span
      role="img"
      aria-label="Code Playground"
      // Just the mark — no card around it.
      className="flex size-9 shrink-0 items-center justify-center"
    >
      <BrandMark className="size-7 text-[12px]" />
    </span>
  );
}

function SoonItem({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span
      aria-disabled="true"
      title={`${label} — coming soon`}
      className={cn(ITEM, "cursor-default text-muted-foreground/70")}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {/* A <span> can't carry aria-label: screen readers get this text instead. */}
      <span className="sr-only">{label} (coming soon)</span>
      {/* Icon-only on phones; names from the sm breakpoint. */}
      <span aria-hidden="true" className="hidden sm:inline">
        {label}
      </span>
      <span
        aria-hidden="true"
        className="hidden rounded-4xl bg-primary/10 px-1.5 py-px text-[9px] font-semibold tracking-wide text-primary uppercase sm:inline"
      >
        Soon
      </span>
    </span>
  );
}

/**
 * App navigation: Home (the landing page), Templates (the playground with
 * the React Vite template; every template is in its Languages panel),
 * plus Courses, which isn't built yet. `beforeLeave` can veto leaving
 * (unsaved work).
 */
export function TopNav({ beforeLeave }: { beforeLeave?: () => boolean }) {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const onTemplates = pathname === "/templates" || pathname.startsWith("/templates/");
  return (
    <nav
      aria-label="Main"
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]"
    >
      <Link
        href="/"
        aria-current={onHome ? "page" : undefined}
        aria-label="Home"
        title="Home"
        onClick={(e) => {
          if (!onHome && beforeLeave && !beforeLeave()) e.preventDefault();
          // Leaving a (cross-origin isolated) template page: a full load.
          else if (onTemplates) {
            e.preventDefault();
            window.location.assign("/");
          }
        }}
        className={cn(
          ITEM,
          onHome
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <House className="size-3.5" />
        <span className="hidden sm:inline">Home</span>
      </Link>
      {/* A plain link: template pages are cross-origin isolated
          (public/_headers), which only a full page load picks up. */}
      <a
        href="/templates/react/"
        aria-current={onTemplates ? "page" : undefined}
        aria-label="Templates"
        title="Templates"
        onClick={(e) => {
          if (!onTemplates && beforeLeave && !beforeLeave()) e.preventDefault();
        }}
        className={cn(
          ITEM,
          onTemplates
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <LayoutTemplate className="size-3.5" />
        <span className="hidden sm:inline">Templates</span>
      </a>
      <SoonItem icon={BookOpen} label="Courses" />
    </nav>
  );
}
