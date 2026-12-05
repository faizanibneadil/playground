"use client";

import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ChevronRight,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { usePlayground } from "@/context/playground-context";
import { iconForPath } from "@/lib/languages";
import {
  allFolders,
  basename,
  buildTree,
  dirname,
  joinPath,
  normalizePath,
  type TreeNode,
} from "@/lib/project-files";
import { cn } from "@/lib/utils";
import { PanelClose } from "./PanelClose";
import { ProjectNameField } from "./ProjectNameField";

type Draft =
  | { kind: "new-file" | "new-folder"; parent: string }
  | { kind: "rename"; path: string; isFolder: boolean };

interface MenuTarget {
  path: string;
  type: "file" | "folder" | "root";
}

const INDENT = 12;

/** Inline text field used for creating and renaming. */
function NameInput({
  depth,
  initial,
  icon,
  onSubmit,
  onCancel,
}: {
  depth: number;
  initial: string;
  icon: ReactNode;
  onSubmit: (name: string) => string | null;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement | null>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    // Select the name without the extension, like VS Code.
    const dot = initial.lastIndexOf(".");
    el.setSelectionRange(0, dot > 0 ? dot : initial.length);
  }, [initial]);

  function submit() {
    if (done.current) return;
    if (!value.trim() || value === initial) {
      done.current = true;
      onCancel();
      return;
    }
    const err = onSubmit(value.trim());
    if (err) setError(err);
    else done.current = true;
  }

  return (
    <div style={{ paddingLeft: depth * INDENT + 8 }} className="py-0.5 pr-2">
      <div className="flex items-center gap-1.5">
        <span className="w-3.5 shrink-0" />
        {icon}
        <input
          ref={ref}
          value={value}
          spellCheck={false}
          aria-label="Name"
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onBlur={submit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              done.current = true;
              onCancel();
            }
          }}
          className={cn(
            "h-6 min-w-0 flex-1 rounded-md border bg-editor px-1.5 font-mono text-xs text-foreground outline-none",
            error ? "border-destructive" : "border-primary",
          )}
        />
      </div>
      {error && (
        <p className="mt-1 pl-5 text-[11px] leading-tight text-destructive">{error}</p>
      )}
    </div>
  );
}

/** Where a name typed into a folder's "new file/folder" field goes. Typing
 * the folder's own path again ("src/Card.tsx" inside src) means that path,
 * not src/src/Card.tsx; a leading "/" starts from the project root. */
function pathForNewItem(parent: string, name: string): string {
  const typed = name.trim();
  if (typed.startsWith("/")) return normalizePath(typed);
  const path = normalizePath(typed);
  if (parent && path.startsWith(`${parent}/`)) return path;
  return joinPath(parent, typed);
}

export function FileExplorer() {
  const { state, actions } = usePlayground();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [menuTarget, setMenuTarget] = useState<MenuTarget>({ path: "", type: "root" });
  const [pendingDelete, setPendingDelete] = useState<MenuTarget | null>(null);
  /** Folder last clicked in the tree — the header's New file/folder buttons create inside it. */
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);

  const tree = buildTree(state.files, state.folders);
  const allFolderPaths = allFolders(state.files, state.folders);

  function startCreate(kind: "new-file" | "new-folder", parent: string) {
    if (parent) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(parent);
        return next;
      });
    }
    setDraft({ kind, parent });
  }

  /** Where the header's "new file / new folder" lands: the last clicked
   * folder, else the active file's folder, else the project root. */
  function currentFolder(): string {
    if (selectedFolder !== null && allFolderPaths.includes(selectedFolder))
      return selectedFolder;
    return state.activePath ? dirname(state.activePath) : "";
  }

  function toggle(path: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderDraftFor(parent: string, depth: number) {
    if (!draft || draft.kind === "rename" || draft.parent !== parent) return null;
    const isFolder = draft.kind === "new-folder";
    return (
      <NameInput
        depth={depth}
        initial=""
        icon={
          isFolder ? (
            <Folder className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <span className="size-3.5 shrink-0" />
          )
        }
        onCancel={() => setDraft(null)}
        onSubmit={(name) => {
          const path = pathForNewItem(parent, name);
          const err = isFolder ? actions.createFolder(path) : actions.createFile(path);
          if (!err) setDraft(null);
          return err;
        }}
      />
    );
  }

  function renderNode(node: TreeNode, depth: number): ReactNode {
    const isFolder = node.type === "folder";
    const isOpen = isFolder && !collapsed.has(node.path);

    if (draft?.kind === "rename" && draft.path === node.path) {
      return (
        <li key={node.path}>
          <NameInput
            depth={depth}
            initial={node.name}
            icon={
              isFolder ? (
                <Folder className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <LanguageIcon
                  {...iconForPath(node.path)}
                  className="size-3.5 text-[8px]"
                />
              )
            }
            onCancel={() => setDraft(null)}
            onSubmit={(name) => {
              const err = actions.renamePath(
                node.path,
                joinPath(dirname(node.path), name),
              );
              if (!err) setDraft(null);
              return err;
            }}
          />
          {isFolder && isOpen && (
            <ul>{node.children.map((child) => renderNode(child, depth + 1))}</ul>
          )}
        </li>
      );
    }

    const isActive = node.path === state.activePath;
    const isTarget = menuTarget.path === node.path && menuTarget.type !== "root";

    return (
      <li key={node.path}>
        <button
          type="button"
          title={node.path}
          onClick={() => {
            if (isFolder) {
              toggle(node.path);
              setSelectedFolder(node.path);
            } else {
              actions.openFile(node.path);
              setSelectedFolder(null);
            }
          }}
          onContextMenu={() => setMenuTarget({ path: node.path, type: node.type })}
          onKeyDown={(e) => {
            if (e.key === "F2") {
              e.preventDefault();
              setDraft({ kind: "rename", path: node.path, isFolder });
            } else if (e.key === "Delete") {
              e.preventDefault();
              setPendingDelete({ path: node.path, type: node.type });
            }
          }}
          style={{ paddingLeft: depth * INDENT + 8 }}
          className={cn(
            "flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-xs outline-none transition-colors",
            "hover:bg-accent/70 focus-visible:bg-accent",
            isActive ? "bg-primary/10 font-medium text-foreground" : "text-foreground/80",
            isTarget && !isActive && "bg-accent/50",
          )}
        >
          {isFolder ? (
            <>
              <ChevronRight
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform",
                  isOpen && "rotate-90",
                )}
              />
              {isOpen ? (
                <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <Folder className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </>
          ) : (
            <>
              <span className="w-3.5 shrink-0" />
              <LanguageIcon {...iconForPath(node.path)} className="size-3.5 text-[8px]" />
            </>
          )}
          <span className="truncate font-mono">{node.name}</span>
        </button>
        {isFolder && isOpen && (
          <ul>
            {renderDraftFor(node.path, depth + 1)}
            {node.children.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  }

  const menuItem =
    "flex w-full cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs text-popover-foreground outline-none select-none data-[highlighted]:bg-accent data-[disabled]:opacity-40";
  const targetFolder =
    menuTarget.type === "folder"
      ? menuTarget.path
      : menuTarget.type === "file"
        ? dirname(menuTarget.path)
        : "";

  return (
    <aside className="flex h-full flex-col bg-panel" aria-label="Files">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-border px-1.5">
        <div className="flex min-w-0 flex-1 items-center">
          <ProjectNameField />
        </div>
        <button
          type="button"
          title="New file"
          aria-label="New file"
          onClick={() => startCreate("new-file", currentFolder())}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FilePlus className="size-3.5" />
        </button>
        <button
          type="button"
          title="New folder"
          aria-label="New folder"
          onClick={() => startCreate("new-folder", currentFolder())}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FolderPlus className="size-3.5" />
        </button>
        <PanelClose id="files" />
      </div>

      <ContextMenu.Root>
        <ContextMenu.Trigger
          className="min-h-0 flex-1 overflow-auto p-1.5"
          onContextMenu={(e) => {
            // Right-click on empty space targets the project root.
            if (e.target === e.currentTarget) setMenuTarget({ path: "", type: "root" });
          }}
          onClick={(e) => {
            // Clicking empty space selects the project root for new files.
            if (e.target === e.currentTarget) setSelectedFolder("");
          }}
        >
          <ul>
            {renderDraftFor("", 0)}
            {tree.map((node) => renderNode(node, 0))}
          </ul>
          <p className="px-3 pt-3 text-[10px] leading-relaxed text-muted-foreground/70">
            Right-click for more options
          </p>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner className="z-50 outline-none">
            <ContextMenu.Popup className="min-w-44 rounded-xl border border-border bg-popover p-1 shadow-xl outline-none">
              <ContextMenu.Item
                className={menuItem}
                onClick={() => startCreate("new-file", targetFolder)}
              >
                <FilePlus className="size-3.5 text-muted-foreground" />
                New file
              </ContextMenu.Item>
              <ContextMenu.Item
                className={menuItem}
                onClick={() => startCreate("new-folder", targetFolder)}
              >
                <FolderPlus className="size-3.5 text-muted-foreground" />
                New folder
              </ContextMenu.Item>
              <div className="my-1 h-px bg-border" />
              <ContextMenu.Item
                className={menuItem}
                disabled={menuTarget.type === "root"}
                onClick={() =>
                  setDraft({
                    kind: "rename",
                    path: menuTarget.path,
                    isFolder: menuTarget.type === "folder",
                  })
                }
              >
                <Pencil className="size-3.5 text-muted-foreground" />
                Rename
                <span className="ml-auto text-[10px] text-muted-foreground">F2</span>
              </ContextMenu.Item>
              <ContextMenu.Item
                className={cn(menuItem, "text-destructive")}
                disabled={menuTarget.type === "root"}
                onClick={() => setPendingDelete(menuTarget)}
              >
                <Trash2 className="size-3.5" />
                Delete
                <span className="ml-auto text-[10px] text-muted-foreground">Del</span>
              </ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {pendingDelete?.type === "folder" ? "folder" : "file"} “
              {basename(pendingDelete?.path ?? "")}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.type === "folder"
                ? "The folder and everything inside it will be removed."
                : "This file will be removed from the project."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (pendingDelete) actions.deletePath(pendingDelete.path);
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
