"use client";

import { Folder } from "lucide-react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { iconForPath, type ProjectFile } from "@/lib/languages";
import { cn } from "@/lib/utils";

interface Row {
  kind: "dir" | "file";
  path: string;
  name: string;
  depth: number;
}

/** Flattens sorted file paths into explorer rows (each folder once, then its files). */
function toRows(files: ProjectFile[]): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const { path } of files) {
    const parts = path.split("/");
    for (let i = 0; i < parts.length - 1; i++) {
      const dir = parts.slice(0, i + 1).join("/");
      if (seen.has(dir)) continue;
      seen.add(dir);
      rows.push({ kind: "dir", path: dir, name: parts[i], depth: i });
    }
    rows.push({
      kind: "file",
      path,
      name: parts[parts.length - 1],
      depth: parts.length - 1,
    });
  }
  return rows;
}

/** Read-only explorer of a template's files: click a file to open it. */
export function TemplateFileTree({
  files,
  activePath,
  dirty,
  onOpen,
}: {
  files: ProjectFile[];
  activePath: string;
  /** Paths edited since they were last synced to the sandbox. */
  dirty: ReadonlySet<string>;
  onOpen: (path: string) => void;
}) {
  return (
    <ul className="py-1 text-[13px]" aria-label="Files">
      {toRows(files).map((row) => {
        const indent = { paddingLeft: `${0.75 + row.depth * 0.85}rem` };
        if (row.kind === "dir") {
          return (
            <li
              key={`d:${row.path}`}
              style={indent}
              className="flex h-7 items-center gap-1.5 pr-2 text-muted-foreground"
            >
              <Folder className="size-3.5 shrink-0" />
              <span className="truncate">{row.name}</span>
            </li>
          );
        }
        const icon = iconForPath(row.path);
        const active = row.path === activePath;
        return (
          <li key={`f:${row.path}`}>
            <button
              type="button"
              style={indent}
              onClick={() => onOpen(row.path)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex h-7 w-full items-center gap-1.5 pr-2 text-left outline-none transition-colors focus-visible:bg-accent",
                active
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <LanguageIcon
                icon={icon.icon}
                monogram={icon.monogram}
                color={icon.color}
                className="size-3.5 text-[8px]"
              />
              <span className="truncate">{row.name}</span>
              {dirty.has(row.path) && (
                <span
                  role="img"
                  aria-label="unsaved"
                  className="ml-auto size-1.5 shrink-0 rounded-full bg-primary"
                />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
