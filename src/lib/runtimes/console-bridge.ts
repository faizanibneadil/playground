/**
 * Plain-JS helper, shared by the preview bridge and the JS worker: rewrites
 * the `data:` / `blob:` URLs that bundled modules run from into short names.
 * Each module carries a `//# sourceURL=<file>` so most frames already read
 * "src/App.jsx:3:5"; anything left (or a module without a name) would
 * otherwise print its whole URL-encoded source — megabytes for React.
 */
export const CLEAN_TEXT_SOURCE = `
function __cleanText(text) {
  if (typeof text !== "string") return text;
  return text
    // An encoded data: URL never contains a raw ":" or whitespace after its
    // comma, so the URL ends right before ":line:col" or the next space.
    .replace(/data:[^,\\s]*?;name=([^;,\\s]+)[^,\\s]*,[^:\\s'"]*/g, function (_m, name) {
      try { return decodeURIComponent(name); } catch (e) { return name; }
    })
    .replace(/data:[^,\\s]*,[^:\\s'"]*/g, "<inline module>")
    .replace(/blob:[a-z-]+:\\/\\/[^/\\s]+\\/[0-9a-f-]{8,}/gi, "<program>");
}
`;

import { INSPECT_SOURCE } from "./inspect";

/** Longest single console message sent to the page (the panel shortens
 * anything over 5,000 characters further, with "Show more"). */
export const MAX_MESSAGE_CHARS = 100_000;

/** Injected first into every preview document: forwards console.* calls and
 * uncaught errors to the parent window, which shows them in the Console
 * section, and shows uncaught errors on the page itself. */
export const CONSOLE_BRIDGE = `
(function () {
  ${CLEAN_TEXT_SOURCE}
  ${INSPECT_SOURCE}

  function clip(text) {
    if (text.length <= ${MAX_MESSAGE_CHARS}) return text;
    return text.slice(0, ${MAX_MESSAGE_CHARS}) + "… [" + (text.length - ${MAX_MESSAGE_CHARS}) + " more characters]";
  }

  // Messages go to the page in batches, not one postMessage per call. One
  // logged after a quiet spell goes at once, so output printed just before
  // an endless loop still arrives.
  var queue = [];
  var scheduled = false;
  var lastFlush = -Infinity;
  function flush() {
    scheduled = false;
    lastFlush = Date.now();
    if (!queue.length) return;
    try {
      window.parent.postMessage({ __playgroundConsole: true, entries: queue }, "*");
    } catch (e) {
      /* ignore */
    }
    queue = [];
  }
  function post(level, text) {
    queue.push({ level: level, message: clip(__cleanText(String(text))) });
    if (queue.length >= 200 || Date.now() - lastFlush > 16) flush();
    else if (!scheduled) {
      scheduled = true;
      setTimeout(flush, 16);
    }
  }

  // console.* print like Node / DevTools (see inspect.ts).
  __installConsole(post);

  // Loop protection (see loop-protect.ts): a loop that keeps the page busy
  // for over 2.5 s is stopped, with an error naming its line. The clock is
  // read only every 256 iterations, so guarded loops stay fast.
  var loops = {};
  window.__playgroundLoop = function (where) {
    var s = loops[where] || (loops[where] = { n: 0, start: 0, last: -Infinity });
    if (++s.n & 255) return false;
    var now = performance.now();
    // A gap means the loop was left and entered again (or iterations are slow).
    if (now - s.last > 100) s.start = now;
    s.last = now;
    if (now - s.start < 2500) return false;
    delete loops[where];
    var text = "Stopped a loop at " + where + " that kept running for over 2.5 seconds. Is it an endless loop? Check its condition.";
    post("error", text);
    showError(text);
    return true;
  };

  // Heartbeat: the playground pings, the page answers. A page stuck in an
  // endless loop can't answer, and the playground stops it.
  window.addEventListener("message", function (event) {
    var d = event.data;
    if (event.source === window.parent && d && d.__playgroundPing) {
      window.parent.postMessage({ __playgroundPong: d.__playgroundPing }, "*");
    }
  });

  // A readable box over the page for uncaught errors, so a crash doesn't
  // just leave a blank preview.
  var overlay = null;
  function showError(text) {
    function render() {
      if (!document.body) return;
      if (!overlay) {
        overlay = document.createElement("div");
        overlay.setAttribute("data-playground-error", "");
        overlay.style.cssText =
          "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;max-height:45%;overflow:auto;" +
          "background:#fef2f2;color:#991b1b;border:1px solid #fecaca;border-radius:8px;" +
          "box-shadow:0 8px 24px rgba(0,0,0,.15);font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:10px 32px 10px 12px;white-space:pre-wrap;";
        var close = document.createElement("button");
        close.textContent = "×";
        close.setAttribute("aria-label", "Dismiss error");
        close.style.cssText =
          "position:absolute;top:4px;right:6px;border:0;background:none;color:inherit;font-size:18px;cursor:pointer;line-height:1;";
        close.onclick = function () {
          overlay.remove();
          overlay = null;
        };
        overlay.appendChild(close);
        overlay.appendChild(document.createElement("div"));
        document.body.appendChild(overlay);
      }
      var body = overlay.lastChild;
      var entry = document.createElement("div");
      entry.textContent = text.split("\\n").slice(0, 6).join("\\n");
      if (body.childNodes.length) entry.style.cssText = "border-top:1px solid #fecaca;margin-top:6px;padding-top:6px;";
      body.appendChild(entry);
    }
    if (document.body) render();
    else document.addEventListener("DOMContentLoaded", render);
  }

  window.addEventListener("error", function (event) {
    var text = __inspect(event.error ? event.error : event.message);
    post("error", text);
    showError(clip(__cleanText(text)));
  });
  window.addEventListener("unhandledrejection", function (event) {
    var text = "Uncaught (in promise) " + __inspect(event.reason);
    post("error", text);
    showError(clip(__cleanText(text)));
  });
})();
`;

/** Injected into every preview document after the console bridge: links
 * must not navigate the sandboxed frame itself (a relative URL would load
 * this site's own pages). Instead:
 *  - "#id" scrolls to that element on the page
 *  - a relative link asks the playground to show that project file
 *  - an absolute (http/https/mailto…) link opens in a new tab */
export const LINK_BRIDGE = `
(function () {
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    var el = event.target;
    var link = el && el.closest ? el.closest("a[href]") : null;
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (!href || /^javascript:/i.test(href)) return;
    if (href.charAt(0) === "#") {
      event.preventDefault();
      var id = decodeURIComponent(href.slice(1));
      var target = id ? (document.getElementById(id) || document.getElementsByName(id)[0]) : null;
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      else if (!id || id === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.indexOf("//") === 0) {
      if (link.target !== "_blank") {
        event.preventDefault();
        window.open(link.href, "_blank", "noopener");
      }
      return;
    }
    event.preventDefault();
    try {
      window.parent.postMessage({ __playgroundNavigate: true, href: href }, "*");
    } catch (e) {
      /* ignore */
    }
  }, true);
})();
`;

export interface PreviewStorage {
  local: Record<string, string>;
  session: Record<string, string>;
  cookies: Record<string, string>;
}

/** The sandboxed preview has no origin of its own, so the browser blocks
 * localStorage, sessionStorage and document.cookie there (SecurityError).
 * This injects working stand-ins seeded with `initial`; every change is sent
 * to the playground, which keeps it across preview reloads (and, for
 * localStorage, across page reloads). */
export const STORAGE_BRIDGE = (initial: PreviewStorage) => `
(function () {
  var data = ${JSON.stringify(initial).replace(/</g, "\\u003c")};
  function save() {
    try {
      window.parent.postMessage({ __playgroundStorage: true, storage: data }, "*");
    } catch (e) {
      /* ignore */
    }
  }
  function makeStorage(store) {
    var api = {
      getItem: function (k) {
        k = String(k);
        return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
      },
      setItem: function (k, v) { store[String(k)] = String(v); save(); },
      removeItem: function (k) { delete store[String(k)]; save(); },
      clear: function () { for (var k in store) delete store[k]; save(); },
      key: function (i) { var keys = Object.keys(store); return i < keys.length ? keys[i] : null; },
    };
    // localStorage.theme = "dark" and localStorage.theme work too.
    return new Proxy(api, {
      get: function (t, p) {
        if (p === "length") return Object.keys(store).length;
        if (p in t || typeof p === "symbol") return t[p];
        return api.getItem(p);
      },
      set: function (t, p, v) { api.setItem(p, v); return true; },
      deleteProperty: function (t, p) { api.removeItem(p); return true; },
      has: function (t, p) { return p in t || Object.prototype.hasOwnProperty.call(store, p); },
      ownKeys: function () { return Object.keys(store); },
      getOwnPropertyDescriptor: function (t, p) {
        if (!Object.prototype.hasOwnProperty.call(store, p)) return undefined;
        return { value: store[p], writable: true, enumerable: true, configurable: true };
      },
    });
  }
  function install(name, value) {
    try {
      window[name];
      return; // Already usable (e.g. a same-origin preview).
    } catch (e) {
      /* blocked: replace it */
    }
    try {
      Object.defineProperty(window, name, { value: value, configurable: true });
    } catch (e) {
      /* ignore */
    }
  }
  install("localStorage", makeStorage(data.local));
  install("sessionStorage", makeStorage(data.session));
  try {
    document.cookie;
  } catch (e) {
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: function () {
        return Object.keys(data.cookies).map(function (k) { return k + "=" + data.cookies[k]; }).join("; ");
      },
      set: function (text) {
        var pair = String(text).split(";")[0];
        var eq = pair.indexOf("=");
        var name = (eq === -1 ? pair : pair.slice(0, eq)).trim();
        var value = eq === -1 ? "" : pair.slice(eq + 1).trim();
        if (!name) return;
        if (/;\\s*(max-age=0|expires=thu, 01 jan 1970)/i.test(text)) delete data.cookies[name];
        else data.cookies[name] = value;
        save();
      },
    });
  }
})();
`;
