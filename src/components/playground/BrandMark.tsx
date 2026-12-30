import { cn } from "@/lib/utils";

/** The playground logo: "{}" on the brand colour. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-sm font-bold text-primary-foreground",
        className,
      )}
    >
      {"{}"}
    </span>
  );
}
