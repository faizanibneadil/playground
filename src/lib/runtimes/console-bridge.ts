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

/** Longest single console message sent to the page (the panel shortens
 * anything over 5,000 characters further, with "Show more"). */
export const MAX_MESSAGE_CHARS = 100_000;

/** Injected first into every preview document: forwards console.* calls and
 * uncaught errors to the parent window, which shows them in the Console
 * section, and shows uncaught errors on the page itself. */
export const CONSOLE_BRIDGE = `
(function () {
  ${CLEAN_TEXT_SOURCE}
  function serialize(arg) {
    if (typeof arg === "string") return arg;
    if (arg instanceof Error) return arg.stack || (arg.name + ": " + arg.message);
    try {
      return JSON.stringify(arg, null, 2);
    } catch (e) {
      try {
        return String(arg);
      } catch (e2) {
        return "[unserializable value]";
      }
    }
  }

  function clip(text) {
    if (text.length <= ${MAX_MESSAGE_CHARS}) return text;
    return text.slice(0, ${MAX_MESSAGE_CHARS}) + "… [" + (text.length - ${MAX_MESSAGE_CHARS}) + " more characters]";
  }

  // Messages go to the page in batches, not one postMessage per call.
  var queue = [];
  var scheduled = false;
  function flush() {
    scheduled = false;
    if (!queue.length) return;
    try {
      window.parent.postMessage({ __playgroundConsole: true, entries: queue }, "*");
    } catch (e) {
      /* ignore */
    }
    queue = [];
  }
  function post(level, args) {
    queue.push({
      level: level,
      message: clip(__cleanText(Array.prototype.map.call(args, serialize).join(" "))),
    });
    if (queue.length >= 200) flush();
    else if (!scheduled) {
      scheduled = true;
      setTimeout(flush, 16);
    }
  }

  ["log", "info", "warn", "error", "debug"].forEach(function (level) {
    var original = console[level] ? console[level].bind(console) : function () {};
    console[level] = function () {
      post(level === "debug" ? "log" : level, arguments);
      original.apply(console, arguments);
    };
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
    var value = event.error ? event.error : event.message;
    post("error", [value]);
    showError(clip(__cleanText(serialize(value))));
  });
  window.addEventListener("unhandledrejection", function (event) {
    var text = "Uncaught (in promise) " + serialize(event.reason);
    post("error", [text]);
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
