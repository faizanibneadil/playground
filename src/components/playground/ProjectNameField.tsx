"use client";

import { FolderCode, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { usePlayground } from "@/context/playground-context";
import { DEFAULT_PROJECT_NAME, sanitizeProjectNameInput } from "@/lib/slugify";
import { cn } from "@/lib/utils";

const MAX_PROJECT_NAME_LENGTH = 100;

export function ProjectNameField() {
  const { state, actions } = usePlayground();
  const projectName = state.projectName;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(projectName);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commit() {
    setEditing(false);
    actions.setProjectName(draft.trim().length > 0 ? draft : DEFAULT_PROJECT_NAME);
  }

  if (editing) {
    return (
      <Input
        ref={inputRef}
        value={draft}
        onChange={(e) =>
          setDraft(
            sanitizeProjectNameInput(e.target.value).slice(0, MAX_PROJECT_NAME_LENGTH),
          )
        }
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setDraft(projectName);
            setEditing(false);
          }
        }}
        spellCheck={false}
        placeholder="project-name"
        maxLength={MAX_PROJECT_NAME_LENGTH}
        className="h-8 w-40 rounded-lg bg-panel font-mono text-xs sm:w-56"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(projectName);
        setEditing(true);
      }}
      title="Click to rename this project"
      className={cn(
        "group flex h-8 min-w-0 max-w-[60vw] items-center gap-2 rounded-lg border border-transparent px-2.5 font-mono text-xs text-foreground/80 outline-none md:max-w-[28vw]",
        "transition-colors hover:border-border hover:bg-panel hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <FolderCode className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{projectName}</span>
      <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}
