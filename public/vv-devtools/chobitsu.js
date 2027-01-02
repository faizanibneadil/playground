// Vivari's service worker puts this file at the start of every previewed page
// (BootOptions.devtools). The name is fixed by Vivari; the script is ours: it sends
// the page's console and errors to the playground, which shows them in Console.
(() => {
  // What Vivari's own script waits for.
  window.chobitsu = { setOnMessage() {}, sendRawMessage() {} };
  if (window.parent === window) return;

  // The address the page's own server knows: a router would take /preview/<port>/ for a
  // part of the route. Vivari's worker remembers the port (scripts/vivari-patches.mjs).
  if (!window.__vvKeepPrefix) {
    const path = location.pathname.replace(/^\/preview\/\d+(?=\/)/, "");
    const { origin, search, hash } = location;
    history.replaceState(history.state, "", origin + path + search + hash);
  }

  const MAX_ITEMS = 100;
  const MAX_DEPTH = 2;
  const MAX_CHARS = 100_000;
  const LINE = 72;

  const quote = (s) =>
    `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n")}'`;
  const own = document.currentScript;
  /** Vivari's lines at the start of a page: the scripts around this one. */
  function extraLines() {
    let lines = 0;
    for (let el = own.nextElementSibling; el; el = el.previousElementSibling)
      if (el.localName === "script") lines += el.textContent.split("\n").length - 1;
    return lines;
  }
  const OWN_URL = new RegExp(
    `(?:${location.origin}(?:/preview/\\d+)?|/preview/\\d+)/([^\\s?:)]*)(\\?[^\\s:)]*)?(:\\d+)?`,
    "g",
  );
  /** "http://host/src/App.jsx?t=1:3:5" → "src/App.jsx:3:5" */
  const clean = (text) =>
    text.replace(OWN_URL, (_, file, _query, line) => {
      const page = file === "" || file.endsWith(".html");
      const at = line && page ? `:${Math.max(1, line.slice(1) - extraLines())}` : line;
      return (file || "index.html") + (at ?? "");
    });

  function nodeText(n) {
    if (n.nodeType === Node.TEXT_NODE) return `#text ${quote(n.textContent)}`;
    if (n.nodeType !== Node.ELEMENT_NODE) return n.nodeName;
    const tag = n.tagName.toLowerCase();
    const attrs = [...n.attributes].slice(0, 6).map((a) => ` ${a.name}="${a.value}"`);
    return `<${tag}${attrs.join("")}>${n.childNodes.length ? "…" : ""}</${tag}>`;
  }

  function wrap(open, parts, close, indent) {
    if (!parts.length) return open + close;
    const line = `${open} ${parts.join(", ")} ${close}`;
    if (line.length <= LINE && !line.includes("\n")) return line;
    const pad = "  ".repeat(indent + 1);
    return `${open}\n${pad}${parts.join(`,\n${pad}`)}\n${"  ".repeat(indent)}${close}`;
  }

  /** A value as Node prints it. */
  function inspect(v, depth = 0, seen = []) {
    if (typeof v === "string") return depth ? quote(v) : v;
    if (typeof v === "bigint") return `${v}n`;
    if (Object.is(v, -0)) return "-0";
    if (typeof v === "function")
      return `[${/^class\b/.test(Function.prototype.toString.call(v)) ? "class" : "Function:"} ${v.name || "(anonymous)"}]`;
    if (typeof v !== "object" || v === null) return String(v);
    if (seen.includes(v)) return "[Circular]";
    if (v instanceof Error) {
      const title = `${v.name}: ${v.message}`;
      const stack = String(v.stack ?? "");
      return clean(stack.includes(v.message) ? stack : `${title}\n${stack}`);
    }
    if (v instanceof Date) return Number.isNaN(+v) ? "Invalid Date" : v.toISOString();
    if (v instanceof RegExp) return String(v);
    if (v instanceof Node) return nodeText(v);
    if (v === window) return "Window {}";
    if (v instanceof Promise) return "Promise {}";

    const proto = Object.getPrototypeOf(v);
    const name = proto === null ? "[Object: null prototype]" : proto.constructor?.name;
    const list = Array.isArray(v) || (ArrayBuffer.isView(v) && "length" in v);
    if (depth > MAX_DEPTH) return `[${name || "Object"}]`;
    const next = (x) => inspect(x, depth + 1, [...seen, v]);
    const more = (total) => (total > MAX_ITEMS ? [`… ${total - MAX_ITEMS} more`] : []);
    if (v instanceof Map || v instanceof Set) {
      const items = [...v].slice(0, MAX_ITEMS);
      const parts =
        v instanceof Map
          ? items.map(([k, x]) => `${next(k)} => ${next(x)}`)
          : items.map(next);
      return wrap(`${name}(${v.size}) {`, [...parts, ...more(v.size)], "}", depth);
    }
    if (list) {
      const parts = Array.from({ length: Math.min(v.length, MAX_ITEMS) }, (_, i) =>
        i in v ? next(v[i]) : "<empty>",
      );
      const label = name === "Array" ? "" : `${name}(${v.length}) `;
      return wrap(`${label}[`, [...parts, ...more(v.length)], "]", depth);
    }
    const keys = Object.keys(v);
    const parts = keys.slice(0, MAX_ITEMS).map((k) => {
      let value;
      try {
        value = next(v[k]);
      } catch {
        value = "[Getter threw]";
      }
      return `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : quote(k)}: ${value}`;
    });
    const label = name && name !== "Object" ? `${name} ` : "";
    return wrap(`${label}{`, [...parts, ...more(keys.length)], "}", depth);
  }

  /** console.log's text, with its %s, %d, %o, %c … */
  function format([first, ...rest]) {
    if (typeof first !== "string")
      return [first, ...rest].map((a) => inspect(a)).join(" ");
    const text = first.replace(/%[sdifoOc%]/g, (code) => {
      if (code === "%%") return "%";
      if (!rest.length) return code;
      const arg = rest.shift();
      if (code === "%c") return "";
      if (code === "%d" || code === "%f") return String(Number(arg));
      if (code === "%i") return String(Number.parseInt(arg, 10));
      return inspect(arg);
    });
    return [text, ...rest.map((a) => inspect(a))].join(" ");
  }

  /** console.table, as columns of text. */
  function table(data) {
    const entries = data instanceof Map ? [...data] : Object.entries(data);
    const rows = entries.map(([index, v]) => ({
      "(index)": String(index),
      ...(v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inspect(x, 1)]))
        : { Values: inspect(v, 1) }),
    }));
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const lines = [Object.fromEntries(columns.map((c) => [c, c])), ...rows];
    const width = columns.map((c) => Math.max(...lines.map((r) => (r[c] ?? "").length)));
    return lines
      .map((r) => columns.map((c, i) => (r[c] ?? "").padEnd(width[i])).join("  "))
      .join("\n");
  }

  // Every loop of the page's own scripts calls this (scripts/loop-guard.mjs). Only time
  // without a pause counts, and none of it while a dialog is open.
  const LOOP_MS = 3000;
  let since = 0;
  const pause = new MessageChannel();
  pause.port1.onmessage = () => {
    since = 0;
  };
  window.__vvLoop = () => {
    const now = performance.now();
    if (!since) {
      since = now;
      pause.port2.postMessage(0);
    } else if (now - since > LOOP_MS) {
      since = 0;
      throw new Error(
        "Endless loop stopped: it ran for 3 seconds without a pause. Check its condition.",
      );
    }
  };
  for (const name of ["alert", "confirm", "prompt"]) {
    const dialog = window[name];
    window[name] = (...args) => {
      const answer = dialog.apply(window, args);
      if (since) since = performance.now();
      return answer;
    };
  }

  // In batches, not one message per call. The first after a quiet spell goes at
  // once, so what is printed just before an endless loop still arrives.
  const queue = [];
  let last = Number.NEGATIVE_INFINITY;
  let timer = 0;
  function flush() {
    clearTimeout(timer);
    timer = 0;
    last = Date.now();
    window.parent.postMessage({ playgroundConsole: queue.splice(0) }, location.origin);
  }
  let indent = "";
  // What the dev servers and React tell their own developers.
  const NOISE = /^(\[vite\]|\[HMR\]|\[Fast Refresh\]|Download the React DevTools)/;
  function send(level, text) {
    if ((level === "log" || level === "info") && NOISE.test(text.trim())) return;
    const message = (indent + text.replaceAll("\n", `\n${indent}`)).slice(0, MAX_CHARS);
    queue.push({ level, message });
    if (queue.length >= 200 || Date.now() - last > 16) flush();
    else timer ||= setTimeout(flush, 16);
  }

  const counts = {};
  const timers = {};
  const elapsed = (label) =>
    `${label}: ${(performance.now() - timers[label]).toFixed(1)}ms`;
  /** What each method shows; the browser's own console still gets everything. */
  const methods = {
    log: (...a) => send("log", format(a)),
    debug: (...a) => send("log", format(a)),
    info: (...a) => send("info", format(a)),
    warn: (...a) => send("warn", format(a)),
    error: (...a) => send("error", format(a)),
    dir: (v) => send("log", inspect(v)),
    dirxml: (...a) => send("log", format(a)),
    table: (v) => send("log", v && typeof v === "object" ? table(v) : inspect(v)),
    trace: (...a) => send("log", `Trace: ${format(a)}`),
    assert: (ok, ...a) => ok || send("error", `Assertion failed: ${format(a)}`),
    count: (label = "default") => {
      counts[label] = (counts[label] ?? 0) + 1;
      send("log", `${label}: ${counts[label]}`);
    },
    countReset: (label = "default") => {
      counts[label] = 0;
    },
    time: (label = "default") => {
      timers[label] = performance.now();
    },
    timeLog: (label = "default", ...a) =>
      label in timers && send("log", `${elapsed(label)} ${format(a)}`),
    timeEnd: (label = "default") => {
      if (label in timers) send("log", elapsed(label));
      delete timers[label];
    },
    group: (...a) => {
      if (a.length) send("log", format(a));
      indent += "  ";
    },
    groupEnd: () => {
      indent = indent.slice(2);
    },
  };
  methods.groupCollapsed = methods.group;
  for (const [name, show] of Object.entries(methods)) {
    const native = console[name].bind(console);
    console[name] = (...args) => {
      native(...args);
      try {
        show(...args);
      } catch {
        // A value that can't be read must not break the page that logs it.
      }
    };
  }

  window.addEventListener(
    "error",
    (e) => {
      // Capturing, so that images and scripts that fail to load count too.
      const { target } = e;
      if (target !== window)
        send(
          "error",
          `Could not load ${clean(target.src || target.href || target.tagName)}`,
        );
      else if (e.error && !(e.error instanceof SyntaxError))
        send("error", `Uncaught ${inspect(e.error)}`);
      // The stack of a syntax error does not say where it is.
      else
        send(
          "error",
          e.message +
            (e.filename ? `\n    at ${clean(`${e.filename}:${e.lineno}`)}` : ""),
        );
    },
    true,
  );
  window.addEventListener("unhandledrejection", (e) =>
    send("error", `Uncaught (in promise) ${inspect(e.reason)}`),
  );

  // Most sites refuse to be shown inside another page: open their links in a tab.
  document.addEventListener("click", (e) => {
    const link = e.target.closest?.("a[href]");
    if (e.defaultPrevented || !link || link.target) return;
    if (!/^https?:$/.test(link.protocol) || link.origin === location.origin) return;
    e.preventDefault();
    window.open(link.href, "_blank", "noopener");
  });

  // A new page: its console starts empty.
  window.parent.postMessage({ playgroundConsole: null }, location.origin);
})();
