import { LanguageSidebar } from "@/components/playground/LanguageSidebar";

/**
 * Full-height row: the languages sidebar, then the playground page. It sits
 * above the [language] segment so switching languages keeps the sidebar
 * mounted, with its scroll position and keyboard focus.
 */
export default function PlaygroundLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh">
      <LanguageSidebar />
      {children}
    </div>
  );
}
