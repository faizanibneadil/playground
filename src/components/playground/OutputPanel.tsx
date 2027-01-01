"use client";

import {
  ChevronRight,
  CircleAlert,
  CircleX,
  Info,
  type LucideIcon,
  RotateCw,
  Zap,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type ConsoleLogEntry, usePlayground } from "@/context/playground-context";
import { basename, dirname, resolveRelative } from "@/lib/project-files";
import type { PreviewStorage } from "@/lib/runtimes/console-bridge";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { PANEL_BUTTON, PanelHeader } from "./PanelHeader";

const AUTO_RUN_DEBOUNCE_MS = 500;
const LOG_LEVELS: ReadonlySet<string> = new Set(["log", "info", "warn", "error"]);

interface ConsoleBridgeMessage {
  __playgroundConsole?: boolean;
  entries?: { level?: unknown; message?: unknown }[];
  /** A relative link was clicked in the preview (see LINK_BRIDGE). */
  __playgroundNavigate?: boolean;
  href?: unknown;
  /** Answer to a heartbeat ping (see CONSOLE_BRIDGE). */
  __playgroundPong?: unknown;
  /** The page changed its storage (see STORAGE_BRIDGE). */
  __playgroundStorage?: boolean;
  storage?: PreviewStorage;
}

const EMPTY_STORAGE: PreviewStorage = { local: {}, session: {}, cookies: {} };
const storageKey = (language: string) => `playground:preview-storage:v1:${language}`;

/** The preview's localStorage as last saved for this language. */
function loadPreviewStorage(language: string): PreviewStorage {
  try {
    const local = JSON.parse(window.localStorage.getItem(storageKey(language)) ?? "{}");
    if (local && typeof local === "object" && !Array.isArray(local))
      return { local, session: {}, cookies: {} };
  } catch {
    // Unreadable — start empty.
  }
  return { ...EMPTY_STORAGE, local: {} };
}

/** Keeps only string values (the page can post anything). */
function stringRecord(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) if (typeof v === "string") out[k] = v;
  return out;
}

/** Console entries longer than this are shortened, with a "Show more" button. */
const LONG_ENTRY_CHARS = 5000;

/* ------------------------------------------------------------------ */
/* Console (web/react)                                                 */
/* ------------------------------------------------------------------ */

const LEVEL_STYLES: Record<string, string> = {
  log: "text-foreground",
  info: "text-code-type",
  warn: "bg-warning/10 text-warning",
  error: "bg-destructive/10 text-destructive",
};
const LEVEL_ICON: Record<string, LucideIcon> = {
  log: ChevronRight,
  info: Info,
  warn: CircleAlert,
  error: CircleX,
};

/** A console message; very long ones start collapsed. */
function ConsoleMessage({ message }: { message: string }) {
  const [expanded, setExpanded] = useState(false);
  if (message.length <= LONG_ENTRY_CHARS || expanded) {
    return <span className="min-w-0 whitespace-pre-wrap break-words">{message}</span>;
  }
  return (
    <span className="min-w-0 whitespace-pre-wrap break-words">
      {message.slice(0, LONG_ENTRY_CHARS)}…{" "}
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="rounded px-1 font-sans text-xs font-medium text-link underline-offset-2 hover:underline"
      >
        Show more ({(message.length - LONG_ENTRY_CHARS).toLocaleString()} characters)
      </button>
    </span>
  );
}

export function ConsoleView({
  logs,
  dropped,
}: {
  logs: ConsoleLogEntry[];
  dropped: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the newest entry on every new log.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs]);

  return (
    <div ref={ref} className="h-full overflow-auto py-1 font-mono text-[13px] leading-5">
      {logs.length === 0 && (
        <p className="px-3 py-2 font-sans text-[13px] text-muted-foreground">
          console.log() output and errors from your page show up here.
        </p>
      )}
      {dropped > 0 && (
        <p className="px-3 py-1 font-sans text-xs text-muted-foreground italic">
          {dropped.toLocaleString()} older message{dropped === 1 ? "" : "s"} hidden —
          showing the last {logs.length.toLocaleString()}.
        </p>
      )}
      {logs.map((entry) => {
        const Icon = LEVEL_ICON[entry.level] ?? ChevronRight;
        return (
          <div
            key={entry.id}
            className={cn(
              "flex items-start gap-2 border-b border-border/60 px-3 py-1",
              LEVEL_STYLES[entry.level] ?? "text-foreground",
            )}
          >
            <Icon
              className={cn(
                "mt-[3px] size-3.5 shrink-0",
                entry.level === "log" && "text-muted-foreground",
              )}
            />
            <ConsoleMessage message={entry.message} />
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

/** The live page of a web project. Programs run in the terminal instead. */
export function OutputPanel() {
  const { state, lang, actions } = usePlayground();
  const runKeys = usePlatform() === "mac" ? "⌘ + Enter" : "Ctrl + Enter";

  const [autoRun, setAutoRun] = useState(true);
  const [srcDoc, setSrcDoc] = useState<{ html: string; key: string }>({
    html: "",
    key: "0",
  });
  const [building, setBuilding] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  /** True once the page stopped answering pings — it was removed. */
  const [hung, setHung] = useState(false);
  const heartbeat = useRef({ answered: true, missed: 0 });

  // Ping the page every second; three unanswered pings in a row (while this
  // tab is visible) mean it's stuck, e.g. in while(true){}. Removing the
  // iframe stops the loop.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new document restarts the heartbeat.
  useEffect(() => {
    setHung(false);
    if (!srcDoc.html) return;
    heartbeat.current = { answered: true, missed: 0 };
    let seq = 0;
    const timer = setInterval(() => {
      const hb = heartbeat.current;
      if (document.visibilityState !== "visible") return;
      hb.missed = hb.answered ? 0 : hb.missed + 1;
      if (hb.missed >= 3) {
        clearInterval(timer);
        setHung(true);
        return;
      }
      hb.answered = false;
      iframeRef.current?.contentWindow?.postMessage({ __playgroundPing: ++seq }, "*");
    }, 1000);
    return () => clearInterval(timer);
  }, [srcDoc.key]);

  /** The preview's storage, kept across rebuilds (see STORAGE_BRIDGE). */
  const previewStorage = useRef<PreviewStorage | null>(null);
  // Files as of the last load/reset — auto-run only reacts to real edits.
  const lastRunFiles = useRef(state.files);

  const pages =
    lang.runtime === "react" && !state.files.some((f) => /\.html?$/i.test(f.path))
      ? [lang.entry]
      : state.files.map((f) => f.path).filter((p) => /\.html?$/i.test(p));
  pages.sort((a, b) =>
    a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b),
  );

  // The HTML page shown in the preview (a picker appears with several pages).
  const [page, setPage] = useState<string | null>(null);
  const previewPage = page && pages.includes(page) ? page : (pages[0] ?? null);

  const rebuildPreview = useEffectEvent(async () => {
    actions.clearLogs();
    setBuilding(true);
    try {
      const { buildPreviewDocument } = await import("@/lib/runtimes/web");
      previewStorage.current ??= loadPreviewStorage(lang.slug);
      const isReact = lang.runtime === "react";
      const html = await buildPreviewDocument(
        state.files,
        previewPage && /\.html?$/i.test(previewPage) ? previewPage : null,
        {
          react: isReact,
          entry: lang.entry,
          storage: previewStorage.current,
        },
      );
      setSrcDoc({ html, key: `${state.runVersion}:${previewPage}` });
    } catch (err) {
      actions.addLog({ level: "error", message: String(err), timestamp: Date.now() });
    } finally {
      setBuilding(false);
    }
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: runVersion / page are the triggers.
  useEffect(() => {
    lastRunFiles.current = state.files;
    void rebuildPreview();
  }, [state.runVersion, previewPage]);

  const requestRun = useEffectEvent(() => {
    void actions.refresh();
  });

  // Debounced live preview while typing.
  useEffect(() => {
    if (state.files === lastRunFiles.current) return;
    if (!autoRun) return;
    const timer = setTimeout(requestRun, AUTO_RUN_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state.files, autoRun]);

  /** Shows the project page a preview link points to (relative to the page
   * shown now), like a browser following the link. */
  function followLink(href: string) {
    const path = href.replace(/[?#].*$/, "");
    const from =
      previewPage && /\.html?$/i.test(previewPage) ? previewPage : "index.html";
    const base = path ? resolveRelative(`${dirname(from)}/x`, path) : from;
    const target = [base, `${base}/index.html`, `${base}.html`].find((p) =>
      pages.includes(p),
    );
    if (target) {
      setPage(target);
      // Same page again: rebuild it, as a browser would reload it.
      if (target === previewPage) void actions.refresh();
      return;
    }
    actions.addLog({
      level: "warn",
      message: `The preview can't open "${href}": no page "${base}" in this project. Add the file, or link to an existing page.`,
      timestamp: Date.now(),
    });
  }

  const handleConsoleMessage = useEffectEvent(
    (event: MessageEvent<ConsoleBridgeMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.__playgroundPong) {
        heartbeat.current.answered = true;
        return;
      }
      if (data?.__playgroundStorage && data.storage) {
        const storage = {
          local: stringRecord(data.storage.local),
          session: stringRecord(data.storage.session),
          cookies: stringRecord(data.storage.cookies),
        };
        previewStorage.current = storage;
        try {
          window.localStorage.setItem(
            storageKey(lang.slug),
            JSON.stringify(storage.local),
          );
        } catch {
          // Full or disabled — it still lasts until the page is reloaded.
        }
        return;
      }
      if (data?.__playgroundNavigate && typeof data.href === "string") {
        followLink(data.href);
        return;
      }
      if (!data?.__playgroundConsole || !Array.isArray(data.entries)) return;
      const now = Date.now();
      const entries = data.entries
        .filter((e) => typeof e?.level === "string" && LOG_LEVELS.has(e.level))
        .map((e) => ({
          level: e.level as ConsoleLogEntry["level"],
          message: typeof e.message === "string" ? e.message : String(e.message),
          timestamp: now,
        }));
      if (entries.length) actions.addLogs(entries);
    },
  );

  useEffect(() => {
    const listener = (event: MessageEvent<ConsoleBridgeMessage>) =>
      handleConsoleMessage(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  return (
    <section className="flex h-full min-w-0 flex-col" aria-label="Preview">
      <PanelHeader id="output">
        {pages.length > 1 && (
          <select
            aria-label="Page to preview"
            value={previewPage ?? ""}
            onChange={(e) => setPage(e.target.value)}
            className="h-6 max-w-32 min-w-0 rounded-md pointer-coarse:h-9 bg-accent px-1.5 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {pages.map((pg) => (
              <option key={pg} value={pg}>
                {basename(pg)}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          aria-label="Live preview"
          aria-pressed={autoRun}
          onClick={() => setAutoRun((v) => !v)}
          title={
            autoRun ? "Live preview is on: updates as you type" : "Live preview is off"
          }
          className={cn(
            PANEL_BUTTON,
            "w-auto gap-1.5 px-1.5 text-[13px] pointer-coarse:w-auto",
            autoRun && "text-link hover:text-link",
          )}
        >
          <Zap className={cn("size-4", autoRun && "fill-current")} />
          <span className="@max-[18rem]:hidden">Live</span>
        </button>
        <button
          type="button"
          onClick={() => void actions.refresh()}
          title={`Refresh preview (${runKeys})`}
          aria-label="Refresh preview"
          // Run in the top bar does the same when there is no room here.
          className={cn(PANEL_BUTTON, "@max-[18rem]:hidden")}
        >
          <RotateCw className={cn("size-4", building && "animate-spin")} />
        </button>
      </PanelHeader>

      <div className="relative min-h-0 flex-1 bg-white">
        {hung ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto bg-panel p-6 text-center">
            <CircleAlert className="size-6 text-warning" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                The page stopped responding
              </p>
              <p className="mt-1 max-w-80 text-[13px] text-muted-foreground">
                A script is probably stuck in an endless loop (for example while (true)
                without a break), so the preview was stopped.
              </p>
            </div>
            <Button onClick={() => void actions.refresh()}>
              <RotateCw />
              Reload preview
            </Button>
          </div>
        ) : (
          <iframe
            key={srcDoc.key}
            ref={iframeRef}
            title="Live preview"
            className="absolute inset-0 size-full border-0 bg-white"
            sandbox="allow-scripts allow-modals allow-forms allow-popups"
            srcDoc={srcDoc.html}
          />
        )}
      </div>
    </section>
  );
}
