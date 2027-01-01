import { cn } from "@/lib/utils";

/** The playground logo: "{}" on its own blue. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-md bg-linear-to-br from-[#2b7fff] to-[#1447e6] font-mono text-[11px] font-bold text-white",
        className,
      )}
    >
      {"{}"}
    </span>
  );
}
