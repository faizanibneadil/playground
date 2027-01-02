"use client";

import "@xterm/xterm/css/xterm.css";
import type { ITheme, Terminal } from "@xterm/xterm";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePlayground } from "@/context/playground-context";
import { type Theme, useTheme } from "@/context/theme-context";
import { EDITOR_FONT_SIZE, TERMINAL_FONT_FAMILY } from "@/lib/monaco/font";
import { resolveCssVar } from "@/lib/monaco/theme";
import { usePlatform } from "@/lib/shortcuts";
import { Session } from "@/lib/vivari/session";
import { PanelHeader } from "./PanelHeader";
import { useWorkspace } from "./workspace";

/** VS Code's terminal colours (terminalColorRegistry.ts), in ANSI order. */
const ANSI: Record<Theme, string[]> = {
  light:
    "#000000 #cd3131 #107c10 #949800 #0451a5 #bc05bc #0598bc #555555 #666666 #cd3131 #14ce14 #b5ba00 #0451a5 #bc05bc #0598bc #a5a5a5".split(
      " ",
    ),
  dark: "#000000 #cd3131 #0dbc79 #e5e510 #2472c8 #bc3fbc #11a8cd #e5e5e5 #666666 #f14c4c #23d18b #f5f543 #3b8eea #d670d6 #29b8db #e5e5e5".split(
    " ",
  ),
};

function terminalTheme(theme: Theme): ITheme {
  const [black, red, green, yellow, blue, magenta, cyan, white, ...bright] = ANSI[theme];
  return {
    background: resolveCssVar("--background"),
    foreground: resolveCssVar("--foreground"),
    cursor: resolveCssVar("--foreground"),
    cursorAccent: resolveCssVar("--background"),
    selectionBackground: theme === "dark" ? "#264f78" : "#add6ff",
    ...{ black, red, green, yellow, blue, magenta, cyan, white },
    brightBlack: bright[0],
    brightRed: bright[1],
    brightGreen: bright[2],
    brightYellow: bright[3],
    brightBlue: bright[4],
    brightMagenta: bright[5],
    brightCyan: bright[6],
    brightWhite: bright[7],
  };
}

/** Ctrl+C copies when text is selected and Ctrl+V pastes; otherwise keys go to
 * the program. On a Mac, Cmd does both by itself and Ctrl is the terminal's. */
function handleKey(term: Terminal, mac: boolean, e: KeyboardEvent): boolean {
  const key = e.key.toLowerCase();
  // Run, from anywhere (see Shortcuts in Playground.tsx).
  if (key === "enter" && (e.ctrlKey || e.metaKey)) return false;
  if (mac || !e.ctrlKey || e.altKey) return true;
  if (key === "v") return false;
  if (key !== "c" || !term.hasSelection()) return true;
  if (e.type === "keydown") {
    e.preventDefault();
    void navigator.clipboard.writeText(term.getSelection());
    term.clearSelection();
  }
  return false;
}

/** A shell in the project's folder. Run types the project's command here. */
export function TerminalPanel() {
  const { state, lang, actions } = usePlayground();
  const { theme } = useTheme();
  const { setRunner } = useWorkspace();
  const mac = usePlatform() === "mac";
  const host = useRef<HTMLDivElement | null>(null);
  const term = useRef<Terminal | null>(null);
  const session = useRef<Session | null>(null);
  const [busy, setBusy] = useState(false);

  const { files, folders, resets } = state;
  const project = useRef({ files, folders, resets });
  project.current = { files, folders, resets };

  /** Run pressed before the session was there. */
  const runsAtMount = useRef(state.userRunVersion);
  const runIfAsked = useEffectEvent(() => {
    if (state.userRunVersion !== runsAtMount.current) onRun();
  });

  const open = useEffectEvent(async (el: HTMLElement, signal: AbortSignal) => {
    const [{ Terminal }, { FitAddon }] = await Promise.all([
      import("@xterm/xterm"),
      import("@xterm/addon-fit"),
      // xterm measures its cells once, with the font that is there.
      document.fonts.load(`${EDITOR_FONT_SIZE}px ${TERMINAL_FONT_FAMILY}`),
    ]);
    if (signal.aborted) return;
    const xterm = new Terminal({
      convertEol: true,
      cursorBlink: true,
      fontFamily: TERMINAL_FONT_FAMILY,
      fontSize: EDITOR_FONT_SIZE,
      // Readable on both backgrounds, whatever colour a program asks for.
      minimumContrastRatio: 4.5,
      scrollback: 5000,
      theme: terminalTheme(theme),
    });
    const fit = new FitAddon();
    xterm.loadAddon(fit);
    xterm.open(el);
    xterm.attachCustomKeyEventHandler((e) => handleKey(xterm, mac, e));
    // A hidden panel has no size: it is fitted when it shows.
    const observer = new ResizeObserver(() => el.clientHeight && fit.fit());
    observer.observe(el);
    if (el.clientHeight) fit.fit();

    const shell = new Session({
      lang,
      runKeys: mac ? "⌘ + Enter" : "Ctrl + Enter",
      size: { cols: xterm.cols, rows: xterm.rows },
      files: () => [
        ...project.current.files,
        ...project.current.folders.map((f) => ({ path: `${f}/`, content: "" })),
      ],
      onDisk: (changes) => actions.syncFromDisk(changes),
      resets: () => project.current.resets,
      onOutput: (text) => xterm.write(text),
      // After what is already queued, so the prompt's line is the one kept.
      onClear: () => xterm.write("", () => xterm.clear()),
      onBusy: setBusy,
    });
    xterm.onData((data) => shell.input(data));
    xterm.onResize(({ cols, rows }) => shell.resize(cols, rows));
    term.current = xterm;
    session.current = shell;
    runIfAsked();
    signal.addEventListener("abort", () => {
      observer.disconnect();
      shell.close();
      xterm.dispose();
      term.current = null;
      session.current = null;
    });
  });
  useEffect(() => {
    const closed = new AbortController();
    if (host.current) void open(host.current, closed.signal);
    return () => closed.abort();
  }, []);

  useEffect(() => {
    if (term.current) term.current.options.theme = terminalTheme(theme);
  }, [theme]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the files are the trigger; the session reads them itself.
  useEffect(() => {
    session.current?.filesChanged();
  }, [files, folders]);

  const onRun = useEffectEvent(() => {
    void session.current?.run();
    // What is typed next answers the program's input(), not the Run button.
    if (lang.kind === "program") term.current?.focus();
  });
  useEffect(() => {
    if (state.userRunVersion) onRun();
  }, [state.userRunVersion]);

  // Run turns into Stop while a program runs. A dev server always does, and there
  // Run reloads the page instead.
  const running = busy && lang.kind === "program";
  useEffect(() => {
    if (!running) return setRunner(null);
    // Not for commands that are over at once, like ls.
    const timer = setTimeout(
      () => setRunner({ running, stop: () => session.current?.stop() }),
      150,
    );
    return () => clearTimeout(timer);
  }, [running, setRunner]);

  return (
    <section className="flex h-full min-w-0 flex-col" aria-label="Terminal">
      <PanelHeader id="terminal" />
      <div className="min-h-0 flex-1 py-2 pl-5">
        {/* Its own black would show at the edges when the page is zoomed. */}
        <div ref={host} className="h-full [&_.xterm-viewport]:bg-transparent!" />
      </div>
    </section>
  );
}
