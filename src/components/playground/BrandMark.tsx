import { cn } from "@/lib/utils";

/** The playground logo: "{}" on the brand gradient. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-primary-foreground shadow-sm",
        className,
      )}
      style={{ backgroundImage: "var(--brand-gradient)" }}
    >
      {"{}"}
    </span>
  );
}
