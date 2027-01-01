"use client";

import {
  ChevronRight,
  CircleAlert,
  CircleX,
  Info,
  Loader2,
  type LucideIcon,
  RotateCw,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type ConsoleLogEntry, usePlayground } from "@/context/playground-context";
import { basename } from "@/lib/project-files";
import { usePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { boot } from "@/lib/vivari/engine";
import { useVmStatus } from "@/lib/vivari/session";
import { PANEL_BUTTON, PanelHeader } from "./PanelHeader";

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

const WAITING = {
  booting: "Starting the environment…",
  installing: "Installing packages… The terminal shows the progress.",
  starting: "Starting the server…",
};

/** The page runs in this tab's own thread, so an endless loop in it freezes the
 * playground too, again after every reload. While a page or an edit is this fresh, a
 * note in storage says so; finding one on opening means the last visit froze. */
const SETTLED_MS = 3000;
const freshKey = (slug: string) => `playground:preview-fresh:${slug}`;

/** What the previewed page sends (public/vv-devtools/chobitsu.js, and "vv-nav" from
 * Vivari's service worker). */
interface PageMessage {
  /** null = a new page. */
  playgroundConsole?: Pick<ConsoleLogEntry, "level" | "message">[] | null;
  source?: string;
  href?: string;
}

/** The live page of a web project. Programs run in the terminal instead. */
export function OutputPanel() {
  const { state, lang, actions } = usePlayground();
  const status = useVmStatus();
  const runKeys = usePlatform() === "mac" ? "⌘ + Enter" : "Ctrl + Enter";
  const frame = useRef<HTMLIFrameElement | null>(null);
  /** The address inside the server, e.g. "/about.html". */
  const [path, setPath] = useState("/");
  const [held, setHeld] = useState(
    () => lang.kind === "web" && localStorage.getItem(freshKey(lang.slug)) !== null,
  );

  const ready = status.phase === "ready" && !held ? status : null;
  const url = ready?.url;
  const pages =
    lang.slug === "html"
      ? state.files.map((f) => f.path).filter((p) => p.endsWith(".html"))
      : [];

  const settled = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const markFresh = useEffectEvent(() => {
    if (lang.kind !== "web" || held) return;
    const key = freshKey(lang.slug);
    try {
      localStorage.setItem(key, "1");
    } catch {
      return;
    }
    clearTimeout(settled.current);
    settled.current = setTimeout(() => localStorage.removeItem(key), SETTLED_MS);
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: every edit reaches the page.
  useEffect(() => markFresh(), [state.files]);
  useEffect(() => {
    if (!held) return;
    // The note was another tab's, and that one is fine.
    const check = (e: StorageEvent) => {
      if (e.key === freshKey(lang.slug) && e.newValue === null) setHeld(false);
    };
    window.addEventListener("storage", check);
    return () => window.removeEventListener("storage", check);
  }, [lang.slug, held]);
  useEffect(() => {
    // Left in the normal way, so nothing froze.
    const clear = () => localStorage.removeItem(freshKey(lang.slug));
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      clearTimeout(settled.current);
      if (!held) clear();
    };
  }, [lang.slug, held]);

  /** (Re)loads the page at `to`, or where it is now. */
  const load = useEffectEvent((to?: string) => {
    const el = frame.current;
    if (!el || !url) return;
    markFresh();
    const next = new URL(url, location.href);
    let now: Location | undefined;
    try {
      // Throws when the page went to another site.
      if (el.contentWindow?.location.pathname) now = el.contentWindow.location;
    } catch {}
    if (to !== undefined) next.pathname += to;
    else if (now?.pathname.startsWith("/")) {
      // A router that doesn't know about the prefix leaves it out ("/about").
      next.pathname = now.pathname.startsWith(next.pathname)
        ? now.pathname
        : next.pathname + now.pathname.slice(1);
      next.search = [next.search.slice(1), now.search.slice(1)].filter(Boolean).join("&");
      next.hash = now.hash;
    }
    // Unlike setting src, this adds no step to the history that Back would stop at.
    el.contentWindow?.location.replace(next.href);
  });
  useEffect(() => {
    const el = frame.current;
    if (!url || !el) return;
    let detach: (() => void) | undefined;
    let gone = false;
    void boot().then((vm) => {
      if (gone) return;
      // Hot reload reaches the page through this.
      detach = vm.attachPreview(el);
      load();
    });
    return () => {
      gone = true;
      detach?.();
    };
  }, [url]);
  const reloads = ready?.reloads;
  useEffect(() => {
    if (reloads) load();
  }, [reloads]);

  const onMessage = useEffectEvent((event: MessageEvent<PageMessage>) => {
    if (event.source !== frame.current?.contentWindow) return;
    if (event.origin !== location.origin) return;
    const { playgroundConsole, source, href } = event.data ?? {};
    if (source === "vv-nav" && href)
      setPath(href.replace(/^\/preview\/\d+/, "").replace(/[?#].*$/, "") || "/");
    if (playgroundConsole === null) actions.clearLogs();
    else if (Array.isArray(playgroundConsole)) {
      const timestamp = Date.now();
      actions.addLogs(
        playgroundConsole.map(({ level, message }) => ({
          level: level in LEVEL_STYLES ? level : "log",
          message: String(message),
          timestamp,
        })),
      );
    }
  });
  useEffect(() => {
    const listener = (event: MessageEvent<PageMessage>) => onMessage(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  return (
    <section className="flex h-full min-w-0 flex-col" aria-label="Preview">
      <PanelHeader id="output">
        {pages.length > 1 && ready && (
          <select
            aria-label="Page to preview"
            value={path === "/" ? "index.html" : path.slice(1)}
            onChange={(e) => load(e.target.value)}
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
          onClick={() => load()}
          disabled={!ready}
          title="Refresh preview"
          aria-label="Refresh preview"
          // Run in the top bar does the same when there is no room here.
          className={cn(PANEL_BUTTON, "@max-[18rem]:hidden")}
        >
          <RotateCw className="size-4" />
        </button>
      </PanelHeader>

      <div className="relative min-h-0 flex-1 bg-panel">
        {ready && (
          <iframe
            ref={frame}
            title="Live preview"
            className="absolute inset-0 size-full border-0 bg-white"
            // Everything but replacing the playground itself with a target="_top" link.
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads"
          />
        )}
        {held ? (
          <Problem
            title="The preview is paused"
            text="The page froze the last time it was open. A script may be stuck in an endless loop (for example while (true) without a break). Check it, then start the preview."
            action="Start preview"
            onAction={() => setHeld(false)}
          />
        ) : status.phase === "stopped" ? (
          <Problem
            title="Nothing to show"
            text={status.message}
            action={`Run (${runKeys})`}
            onAction={() => actions.refresh()}
          />
        ) : status.phase === "failed" ? (
          <Problem
            title="The preview could not start"
            text={status.message}
            action="Try again"
            onAction={() => actions.refresh()}
          />
        ) : (
          status.phase !== "ready" && (
            <p
              role="status"
              className="absolute inset-0 flex items-center justify-center gap-2 p-6 text-[13px] text-muted-foreground"
            >
              <Loader2 className="size-3.5 shrink-0 animate-spin" />
              {WAITING[status.phase]}
            </p>
          )
        )}
      </div>
    </section>
  );
}

function Problem({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto bg-panel p-6 text-center">
      <CircleAlert className="size-6 text-warning" />
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 max-w-80 text-[13px] text-muted-foreground">{text}</p>
      </div>
      <Button onClick={onAction}>{action}</Button>
    </div>
  );
}
