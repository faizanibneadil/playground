import type { CSSProperties } from "react";
import { arrange, type Layout } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { useWorkspace } from "./workspace";

/** A small drawing of a layout, made by the same code that lays out the
 * real workspace. */
export function LayoutMap({
  layout,
  className,
}: {
  layout: Partial<Layout>;
  className?: string;
}) {
  const { fullLayout, panels } = useWorkspace();
  const { columns, rows, areas } = arrange(
    fullLayout(layout),
    "columns",
    panels.map((p) => p.id),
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
            id === "editor" ? "bg-muted-foreground" : "bg-muted-foreground/35",
          )}
        />
      ))}
    </span>
  );
}
