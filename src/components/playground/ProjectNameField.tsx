"use client";

import { useEffect, useRef, useState } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { Input } from "@/components/ui/input";
import { usePlayground } from "@/context/playground-context";
import { DEFAULT_PROJECT_NAME, sanitizeProjectNameInput } from "@/lib/slugify";
import { cn } from "@/lib/utils";

const MAX_PROJECT_NAME_LENGTH = 100;

export function ProjectNameField({ className }: { className?: string }) {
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
        className={cn(
          "h-7 w-full rounded-md bg-panel text-[13px] pointer-coarse:h-9",
          className,
        )}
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
        "group relative flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground pointer-coarse:h-9 outline-none",
        "transition-colors hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span className="truncate">{projectName}</span>
      <Codicon
        name="edit"
        className="absolute right-2 text-sm leading-none text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 max-md:hidden"
      />
    </button>
  );
}
