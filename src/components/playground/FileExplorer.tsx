"use client";

import { ContextMenu } from "@base-ui/react/context-menu";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Codicon } from "@/components/icons/Codicon";
import { LanguageIcon } from "@/components/icons/LanguageIcon";
import { AlertDialog } from "@/components/ui/alert-dialog";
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
import { MENU_ITEM, MENU_POPUP, MENU_SEPARATOR } from "./menu";
import { PanelButton } from "./PanelButton";
import { PanelHeader } from "./PanelHeader";

type Draft =
  | { kind: "new-file" | "new-folder"; parent: string }
  | { kind: "rename"; path: string; isFolder: boolean };

interface MenuTarget {
  path: string;
  type: "file" | "folder" | "root";
}

const NEW = [
  { kind: "new-file", label: "New file", icon: "new-file" },
  { kind: "new-folder", label: "New folder", icon: "new-folder" },
] as const;

/** A folder's arrow sits 3px further in than a file's icon. */
const FOLDER_ICON = "-mr-[3px] ml-[3px]";

/** VS Code's: a nested name starts 8px further in. */
const indent = (depth: number) => depth * 8 + 8;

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
    <div style={{ paddingLeft: indent(depth) }}>
      <div className="flex h-5.5 items-center gap-1.5 pointer-coarse:h-10">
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
            "h-5.5 min-w-0 flex-1 rounded-md border bg-(--input-fill) text-[13px] text-foreground outline-none",
            error ? "border-destructive" : "border-primary",
          )}
        />
      </div>
      {error && (
        <p className="mt-1 pl-5 text-xs leading-tight text-destructive">{error}</p>
      )}
    </div>
  );
}

/** A folder's contents, with a line down from its arrow. */
function Branch({ depth, children }: { depth: number; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a tree's group, not a form's.
    <ul role="group" className="relative">
      <span
        aria-hidden
        style={{ left: indent(depth) + 8 }}
        className="pointer-events-none absolute inset-y-0 w-px bg-(--tree-guide)"
      />
      {children}
    </ul>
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
  const [projectOpen, setProjectOpen] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [menuTarget, setMenuTarget] = useState<MenuTarget>({ path: "", type: "root" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MenuTarget | null>(null);
  /** Folder last clicked in the tree — the header's New file/folder buttons create inside it. */
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);

  const tree = buildTree(state.files, state.folders);
  const root = useRef<HTMLUListElement | null>(null);
  /** The one row Tab stops at; the arrows go to the others. */
  const [current, setCurrent] = useState<string | null>(null);
  const rows: string[] = [];
  const listRows = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      rows.push(node.path);
      if (node.type === "folder" && !collapsed.has(node.path)) listRows(node.children);
    }
  };
  listRows(tree);
  const tabStop = [current, state.activePath, rows[0]].find((p) => p && rows.includes(p));

  function focusRow(path: string | undefined) {
    const all = root.current?.querySelectorAll<HTMLElement>("[role=treeitem]") ?? [];
    for (const row of all) if (row.title === path) row.focus();
  }

  /** The row to focus once a name field is gone. */
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (draft || focusNext.current === null) return;
    focusRow(focusNext.current);
    focusNext.current = null;
  });
  function endDraft(path: string) {
    // Not when the field closed because the user clicked elsewhere.
    if (root.current?.contains(document.activeElement)) focusNext.current = path;
    setDraft(null);
  }

  /** The keys of a tree, as in VS Code. Enter is the row's own click. */
  function onTreeKey(e: KeyboardEvent) {
    const row = (e.target as HTMLElement).closest<HTMLElement>("[role=treeitem]");
    if (!row) return;
    const path = row.title;
    const at = rows.indexOf(path);
    const expanded = row.getAttribute("aria-expanded");
    if (e.key === "ArrowDown") focusRow(rows[at + 1]);
    else if (e.key === "ArrowUp") focusRow(rows[at - 1]);
    else if (e.key === "Home") focusRow(rows[0]);
    else if (e.key === "End") focusRow(rows.at(-1));
    else if (e.key === "ArrowRight") {
      if (expanded === "false") toggle(path);
      else if (expanded) focusRow(rows[at + 1]);
    } else if (e.key === "ArrowLeft") {
      if (expanded === "true") toggle(path);
      else focusRow(dirname(path));
    } else return;
    e.preventDefault();
  }

  const allFolderPaths = allFolders(state.files, state.folders);

  function startCreate(kind: "new-file" | "new-folder", parent: string) {
    setProjectOpen(true);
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
            <Codicon name="chevron-right" className={FOLDER_ICON} />
          ) : (
            <span className="size-4 shrink-0" />
          )
        }
        onCancel={() => endDraft(parent)}
        onSubmit={(name) => {
          const path = pathForNewItem(parent, name);
          const err = isFolder ? actions.createFolder(path) : actions.createFile(path);
          if (!err) endDraft(path);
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
        <li key={node.path} role="none">
          <NameInput
            depth={depth}
            initial={node.name}
            icon={
              isFolder ? (
                <Codicon name="chevron-right" className={FOLDER_ICON} />
              ) : (
                <LanguageIcon {...iconForPath(node.path)} className="size-4 text-[8px]" />
              )
            }
            onCancel={() => endDraft(node.path)}
            onSubmit={(name) => {
              const path = joinPath(dirname(node.path), name);
              const err = actions.renamePath(node.path, path);
              if (!err) endDraft(normalizePath(path));
              return err;
            }}
          />
          {isFolder && isOpen && (
            <Branch depth={depth}>
              {node.children.map((child) => renderNode(child, depth + 1))}
            </Branch>
          )}
        </li>
      );
    }

    const isActive = node.path === state.activePath;
    const isTarget =
      menuOpen && menuTarget.path === node.path && menuTarget.type !== "root";

    return (
      <li key={node.path} role="none">
        <button
          type="button"
          role="treeitem"
          aria-level={depth + 1}
          aria-expanded={isFolder ? isOpen : undefined}
          aria-selected={isActive}
          tabIndex={node.path === tabStop ? 0 : -1}
          title={node.path}
          onFocus={() => setCurrent(node.path)}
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
          style={{ paddingLeft: indent(depth) }}
          className={cn(
            "flex h-5.5 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] pointer-coarse:h-10 text-foreground outline-none",
            "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
            isActive ? "bg-accent" : "hover:bg-(--row-hover)",
            isTarget && "ring-1 ring-ring ring-inset",
          )}
        >
          {isFolder ? (
            <Codicon
              name={isOpen ? "chevron-down" : "chevron-right"}
              className={FOLDER_ICON}
            />
          ) : (
            <LanguageIcon {...iconForPath(node.path)} className="size-4 text-[8px]" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {isFolder && isOpen && (
          <Branch depth={depth}>
            {renderDraftFor(node.path, depth + 1)}
            {node.children.map((child) => renderNode(child, depth + 1))}
          </Branch>
        )}
      </li>
    );
  }

  const targetFolder =
    menuTarget.type === "folder"
      ? menuTarget.path
      : menuTarget.type === "file"
        ? dirname(menuTarget.path)
        : "";

  return (
    <aside className="group/explorer flex h-full flex-col" aria-label="Explorer">
      <PanelHeader id="files" />
      <div className="mx-[5px] flex h-7 shrink-0 items-center gap-0.5 pr-[3px] pointer-coarse:h-10">
        <button
          type="button"
          aria-expanded={projectOpen}
          onClick={() => setProjectOpen((open) => !open)}
          className="flex h-full min-w-0 flex-1 items-center gap-0.5 rounded-md pl-1.5 text-left text-xs font-semibold outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <Codicon name={projectOpen ? "chevron-down" : "chevron-right"} />
          <span className="truncate">{state.projectName}</span>
        </button>
        {NEW.map(({ kind, label, icon }) => (
          <PanelButton
            key={kind}
            icon={icon}
            label={label}
            onClick={() => startCreate(kind, currentFolder())}
            className="opacity-0 group-focus-within/explorer:opacity-100 group-hover/explorer:opacity-100 pointer-coarse:opacity-100"
          />
        ))}
      </div>

      <ContextMenu.Root onOpenChange={setMenuOpen}>
        <ContextMenu.Trigger
          hidden={!projectOpen}
          className="min-h-0 flex-1 overflow-auto px-[5px] pb-1.5"
          onContextMenu={(e) => {
            // Right-click on empty space targets the project root.
            if (e.target === e.currentTarget) setMenuTarget({ path: "", type: "root" });
          }}
          onClick={(e) => {
            // Clicking empty space selects the project root for new files.
            if (e.target === e.currentTarget) setSelectedFolder("");
          }}
        >
          {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: HTML has no tree. */}
          <ul ref={root} role="tree" aria-label="Files" onKeyDown={onTreeKey}>
            {renderDraftFor("", 0)}
            {tree.map((node) => renderNode(node, 0))}
          </ul>
          <p className="hidden px-3 pt-3 text-xs leading-relaxed text-muted-foreground pointer-coarse:block">
            Hold a file to rename or delete it.
          </p>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner className="z-50 outline-none">
            <ContextMenu.Popup className={MENU_POPUP}>
              <ContextMenu.Item
                className={MENU_ITEM}
                onClick={() => startCreate("new-file", targetFolder)}
              >
                New file
              </ContextMenu.Item>
              <ContextMenu.Item
                className={MENU_ITEM}
                onClick={() => startCreate("new-folder", targetFolder)}
              >
                New folder
              </ContextMenu.Item>
              <div className={MENU_SEPARATOR} />
              <ContextMenu.Item
                className={MENU_ITEM}
                disabled={menuTarget.type === "root"}
                onClick={() =>
                  setDraft({
                    kind: "rename",
                    path: menuTarget.path,
                    isFolder: menuTarget.type === "folder",
                  })
                }
              >
                Rename
                <span className="ml-auto pl-10 opacity-60">F2</span>
              </ContextMenu.Item>
              <ContextMenu.Item
                className={MENU_ITEM}
                disabled={menuTarget.type === "root"}
                onClick={() => setPendingDelete(menuTarget)}
              >
                Delete
                <span className="ml-auto pl-10 opacity-60">Del</span>
              </ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={
          <>
            Are you sure you want to delete{" "}
            {pendingDelete?.type === "folder" && "the folder "}“
            {basename(pendingDelete?.path ?? "")}”?
          </>
        }
        description={
          pendingDelete?.type === "folder"
            ? "Everything inside it will be removed from the project too."
            : "It will be removed from the project."
        }
        action="Delete"
        onAction={() => pendingDelete && actions.deletePath(pendingDelete.path)}
      />
    </aside>
  );
}
