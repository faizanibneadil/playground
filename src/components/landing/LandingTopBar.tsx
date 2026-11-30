"use client";

import { useRouter } from "next/navigation";
import { LanguagePicker } from "@/components/playground/LanguagePicker";
import { ThemeToggle } from "@/components/playground/ThemeToggle";

/** Top bar of the initial state: no language selected yet, so the picker shows the logo. */
export function LandingTopBar() {
  const router = useRouter();
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
      <LanguagePicker current={null} onChoose={(l) => router.push(`/${l.slug}/`)} />
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
