import { LandingTopBar } from "./LandingTopBar";
import { LegacyLinkRedirect } from "./LegacyLinkRedirect";

/** Initial state: no language selected and no panels — the top bar plus the landing page. */
export function LandingPage() {
  return (
    <div className="flex h-dvh flex-col bg-background">
      <LegacyLinkRedirect />
      <LandingTopBar />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <h1 className="p-10 text-3xl font-semibold">Code playground</h1>
      </main>
    </div>
  );
}
