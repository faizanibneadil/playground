"use client";

import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ProjectFile } from "@/lib/languages";
import type { TemplateFiles } from "@/lib/template-files";
import { type SandboxPhase, TemplateSandbox } from "@/lib/wasmer/template-sandbox";

export interface LogLine {
  id: number;
  text: string;
  stream: "stdout" | "stderr" | "system";
}

export type SandboxStatus = { phase: "idle" | SandboxPhase; detail?: string };

const MAX_LOG_LINES = 2000;
/** Wait for typing to pause before writing to the sandbox. */
const WRITE_DELAY_MS = 400;
/** Vite polls for changes every 300 ms (see scripts/sandbox/start.cjs). */
const RELOAD_DELAY_MS = 900;

function pushLog(
  setLogs: Dispatch<SetStateAction<LogLine[]>>,
  nextId: RefObject<number>,
  text: string,
  stream: LogLine["stream"],
) {
  const id = nextId.current++;
  setLogs((prev) => {
    const next =
      prev.length >= MAX_LOG_LINES ? prev.slice(-MAX_LOG_LINES + 1) : prev.slice();
    next.push({ id, text, stream });
    return next;
  });
}

/** Navigates the (cross-origin) preview to its URL again. */
function reloadIframe(iframe: HTMLIFrameElement | null) {
  if (iframe) iframe.setAttribute("src", iframe.src);
}

/**
 * Boots a template in a Wasmer sandbox once the page is cross-origin
 * isolated and its files are loaded, keeps the sandbox's files in sync with
 * the editor, and exposes the preview iframe's container. The sandbox
 * lives as long as the hook (above the workspace panels), so closing and
 * reopening the Preview panel only re-attaches the iframe.
 */
export function useTemplateSandbox({
  files,
  editable,
  enabled,
}: {
  /** The template as loaded (all files, binary assets included). */
  files: TemplateFiles | null;
  /** Current editor contents. */
  editable: ProjectFile[];
  enabled: boolean;
}) {
  const [status, setStatus] = useState<SandboxStatus>({ phase: "idle" });
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const [run, setRun] = useState(0);
  /** Where the preview iframe goes: the Preview panel, while it's open. */
  const previewRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const sandboxRef = useRef<TemplateSandbox | null>(null);
  const editableRef = useRef(editable);
  editableRef.current = editable;
  /** Last content written to the sandbox, per path. */
  const synced = useRef(new Map<string, string>());
  const nextLogId = useRef(0);

  // Boot (and re-boot on restart).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` changes only to restart the sandbox.
  useEffect(() => {
    if (!enabled || !files) return;
    let cancelled = false;
    let sandbox: TemplateSandbox | null = null;
    const events = {
      onPhase: (phase: SandboxPhase, detail?: string) => {
        if (!cancelled) setStatus({ phase, detail });
      },
      onLog: (line: string, stream: LogLine["stream"]) => {
        if (!cancelled) pushLog(setLogs, nextLogId, line, stream);
      },
    };

    // Start from the editor's current contents (a restart keeps edits).
    const initial: Record<string, string | Uint8Array> = { ...files.all };
    for (const f of editableRef.current) initial[f.path] = f.content;
    synced.current = new Map(editableRef.current.map((f) => [f.path, f.content]));
    setDirty(new Set());
    setLogs([]);
    setStatus({ phase: "downloading" });
    pushLog(
      setLogs,
      nextLogId,
      "Starting a Wasmer sandbox with Edge.js (Node.js on WASIX)…",
      "system",
    );

    (async () => {
      try {
        sandbox = await TemplateSandbox.create(initial, events);
        if (cancelled) return;
        sandboxRef.current = sandbox;
        const server = await sandbox.start(events);
        if (cancelled) return;
        const iframe = server.createIframe({
          title: "Vite preview",
          className: "size-full border-0 bg-white",
        });
        iframeRef.current = iframe;
        previewRef.current?.replaceChildren(iframe);
      } catch (error) {
        if (cancelled) return;
        const message = (error as Error)?.message ?? String(error);
        setStatus({ phase: "error", detail: message });
        pushLog(setLogs, nextLogId, message, "system");
      }
    })();

    return () => {
      cancelled = true;
      sandboxRef.current = null;
      iframeRef.current = null;
      previewRef.current?.replaceChildren();
      void sandbox?.dispose();
    };
  }, [enabled, files, run]);

  // Sync edits: debounce, write changed files, then reload the preview.
  useEffect(() => {
    const changed = editable.filter((f) => synced.current.get(f.path) !== f.content);
    setDirty(new Set(changed.map((f) => f.path)));
    if (changed.length === 0 || status.phase !== "ready") return;
    const timer = window.setTimeout(async () => {
      const sandbox = sandboxRef.current;
      if (!sandbox) return;
      try {
        for (const f of changed) {
          await sandbox.writeFile(f.path, f.content);
          synced.current.set(f.path, f.content);
        }
        setDirty(
          new Set(
            editableRef.current
              .filter((f) => synced.current.get(f.path) !== f.content)
              .map((f) => f.path),
          ),
        );
        window.setTimeout(() => reloadIframe(iframeRef.current), RELOAD_DELAY_MS);
      } catch (error) {
        pushLog(
          setLogs,
          nextLogId,
          `Couldn't save: ${(error as Error)?.message ?? error}`,
          "system",
        );
      }
    }, WRITE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [editable, status.phase]);

  return {
    status,
    logs,
    dirty,
    /** Callback ref for the element that shows the preview. */
    attachPreview: (el: HTMLDivElement | null) => {
      previewRef.current = el;
      if (el && iframeRef.current && iframeRef.current.parentElement !== el)
        el.replaceChildren(iframeRef.current);
    },
    restart: () => setRun((n) => n + 1),
    reloadPreview: () => reloadIframe(iframeRef.current),
  };
}
