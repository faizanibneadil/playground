import { BrandMark } from "@/components/playground/BrandMark";
import { ThemeToggle } from "@/components/playground/ThemeToggle";

/** Top bar of the initial state: just the logo (no language yet) and the theme toggle. */
export function LandingTopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
      <span
        role="img"
        aria-label="Code Playground"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-panel shadow-xs"
      >
        <BrandMark />
      </span>
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
