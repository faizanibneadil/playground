import type { CSSProperties } from "react";
import { arrange, type LayoutChange } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { useWorkspace } from "./workspace";

/** A small drawing of a layout, made by the same code that lays out the
 * real workspace. */
export function LayoutMap({
  layout,
  className,
}: {
  layout: LayoutChange;
  className?: string;
}) {
  const { fullLayout, panels } = useWorkspace();
  const { columns, rows, areas } = arrange(
    fullLayout(layout),
    panels.map((p) => p.id),
  );
  return (
    <span
      aria-hidden
      className={cn("grid", className)}
      style={
        {
          "--scale-x": 0.09,
          "--scale-y": 0.06,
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
