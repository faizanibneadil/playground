import type { CSSProperties } from "react";
import { arrange, DEFAULT_LAYOUT, type Layout, PANEL_IDS } from "@/lib/layout";
import { cn } from "@/lib/utils";

/** A small drawing of a layout, made by the same code that lays out the
 * real workspace. */
export function LayoutMap({
  layout,
  className,
}: {
  layout: Partial<Layout>;
  className?: string;
}) {
  const { columns, rows, areas } = arrange(
    { ...DEFAULT_LAYOUT, ...layout },
    "columns",
    PANEL_IDS,
  );
  return (
    <span
      aria-hidden
      className={cn("grid", className)}
      style={
        {
          "--map-scale": 0.05,
          "--gutter": "2px",
          gridTemplateColumns: columns,
          gridTemplateRows: rows,
        } as CSSProperties
      }
    >
      {Object.entries(areas).map(([id, area]) => (
        <span
          key={id}
          style={{ gridArea: area }}
          className={cn(
            "rounded-[2px]",
            id === "editor" ? "bg-muted-foreground" : "bg-muted-foreground/35",
          )}
        />
      ))}
    </span>
  );
}
