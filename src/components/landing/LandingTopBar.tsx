import { ThemeToggle } from "@/components/playground/ThemeToggle";
import { BrandBox, TopNav } from "@/components/playground/TopNav";

/** Top bar of the landing page: logo, navigation and the theme toggle. */
export function LandingTopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2">
      <BrandBox />
      <TopNav />
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
