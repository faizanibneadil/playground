import { Suspense } from "react";
import { Playground } from "@/components/playground/Playground";
import { PlaygroundProvider } from "@/context/playground-context";
import { DEFAULT_LANGUAGE } from "@/lib/languages";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <PlaygroundProvider language={DEFAULT_LANGUAGE}>
        <Playground />
      </PlaygroundProvider>
    </Suspense>
  );
}
