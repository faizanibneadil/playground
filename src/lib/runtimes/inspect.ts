/**
 * Plain-JS source, injected into the JS worker and into every preview page:
 * a Node-style value inspector and a full `console` built on it.
 *
 *   __inspect(value)          → "Map(1) { 'a' => 1 }", "[ 1, 2, 3 ]", "NaN", "10n", …
 *   __formatArgs(args)        → console.log's text, with %s %d %i %f %o %O %c
 *   __installConsole(emit)    → replaces console.* ; emit(level, text) gets
 *                               "log" | "info" | "warn" | "error" and the text
 *
 * Kept dependency-free and ES2017-only so it runs as-is in both places.
 */
export const INSPECT_SOURCE = String.raw`
var __inspect = (function () {
  var IDENT = /^[A-Za-z_$][\w$]*$/;
  var MAX_ITEMS = 100;
  var MAX_DEPTH = 2;
  var BREAK = 72;

  function quote(s) {
    return "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n") + "'";
  }
  function keyText(k) {
    if (typeof k === "symbol") return "[" + String(k) + "]";
    return IDENT.test(k) ? k : quote(k);
  }
  function ctorName(v) {
    try {
      var proto = Object.getPrototypeOf(v);
      if (proto === null) return null;
      var c = proto && proto.constructor;
      return c && typeof c.name === "string" ? c.name : "";
    } catch (e) {
      return "";
    }
  }
  function isNode(v) {
    return typeof Node !== "undefined" && v instanceof Node;
  }
  function nodeText(n) {
    if (n.nodeType === 1) {
      var s = "<" + n.tagName.toLowerCase();
      for (var i = 0; i < n.attributes.length && i < 6; i++) {
        var a = n.attributes[i];
        s += " " + a.name + (a.value ? '="' + a.value + '"' : "");
      }
      return s + ">" + (n.childNodes.length ? "…</" + n.tagName.toLowerCase() + ">" : "</" + n.tagName.toLowerCase() + ">");
    }
    if (n.nodeType === 3) return "#text " + quote(n.textContent || "");
    if (n.nodeType === 9) return "#document";
    if (n.nodeType === 8) return "<!--" + n.textContent + "-->";
    return n.nodeName;
  }
  function wrap(open, parts, close, indent) {
    if (parts.length === 0) return open.replace(/ $/, "") + close.replace(/^ /, "");
    var one = open + parts.join(", ") + close;
    if (one.length <= BREAK && one.indexOf("\n") === -1) return one;
    var pad = new Array(indent + 2).join("  ");
    var outer = new Array(indent + 1).join("  ");
    return open.replace(/ $/, "") + "\n" + pad + parts.join(",\n" + pad) + "\n" + outer + close.replace(/^ /, "");
  }
  function errorText(e) {
    var clean = typeof __cleanText === "function" ? __cleanText : function (t) { return t; };
    var text = e && e.stack ? String(e.stack) : String(e && e.name) + ": " + String(e && e.message);
    // Drop the runner's own frames (blob: URLs), then shorten data: URLs.
    text = clean(text.split("\n").filter(function (l) { return !/^\s*at .*(blob:|name=__runner__)/.test(l); }).join("\n"));
    var message = e && e.message ? clean(String(e.message)) : "";
    if (message && text.indexOf(message) === -1) text = (e.name || "Error") + ": " + message + "\n" + text;
    return text;
  }

  function inspect(v, depth, seen, indent, top) {
    switch (typeof v) {
      case "string": return top ? v : quote(v);
      case "number": return Object.is(v, -0) ? "-0" : String(v);
      case "bigint": return String(v) + "n";
      case "boolean": return String(v);
      case "undefined": return "undefined";
      case "symbol": return String(v);
      case "function": {
        var src = "";
        try { src = Function.prototype.toString.call(v); } catch (e) {}
        if (/^class\b/.test(src)) return "[class " + (v.name || "(anonymous)") + "]";
        return "[Function: " + (v.name || "(anonymous)") + "]";
      }
    }
    if (v === null) return "null";
    if (seen.indexOf(v) !== -1) return "[Circular]";
    if (v instanceof Error) return errorText(v);
    if (v instanceof Date) return isNaN(v.getTime()) ? "Invalid Date" : v.toISOString();
    if (v instanceof RegExp) return String(v);
    if (isNode(v)) return nodeText(v);
    if (typeof Window !== "undefined" && v instanceof Window) return "Window {}";
    if (typeof Promise !== "undefined" && v instanceof Promise) return "Promise { <pending or settled> }";
    if (typeof WeakMap !== "undefined" && v instanceof WeakMap) return "WeakMap { <items unknown> }";
    if (typeof WeakSet !== "undefined" && v instanceof WeakSet) return "WeakSet { <items unknown> }";
    if (v instanceof ArrayBuffer) return "ArrayBuffer { byteLength: " + v.byteLength + " }";

    var name = ctorName(v);
    if (depth > MAX_DEPTH) {
      if (Array.isArray(v)) return "[Array]";
      return "[" + (name || "Object") + "]";
    }
    seen = seen.concat([v]);
    var parts = [];
    var next = function (x) { return inspect(x, depth + 1, seen, indent + 1, false); };

    if (v instanceof Map) {
      var mi = 0;
      v.forEach(function (val, key) {
        if (mi++ < MAX_ITEMS) parts.push(next(key) + " => " + next(val));
      });
      if (v.size > MAX_ITEMS) parts.push("... " + (v.size - MAX_ITEMS) + " more items");
      return wrap((name || "Map") + "(" + v.size + ") { ", parts, " }", indent);
    }
    if (v instanceof Set) {
      var si = 0;
      v.forEach(function (val) {
        if (si++ < MAX_ITEMS) parts.push(next(val));
      });
      if (v.size > MAX_ITEMS) parts.push("... " + (v.size - MAX_ITEMS) + " more items");
      return wrap((name || "Set") + "(" + v.size + ") { ", parts, " }", indent);
    }
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      var len = v.length;
      var holes = 0;
      for (var i = 0; i < Math.min(len, MAX_ITEMS); i++) {
        if (Array.isArray(v) && !(i in v)) { holes++; continue; }
        if (holes) { parts.push("<" + holes + " empty item" + (holes > 1 ? "s" : "") + ">"); holes = 0; }
        parts.push(next(v[i]));
      }
      if (holes) parts.push("<" + holes + " empty item" + (holes > 1 ? "s" : "") + ">");
      if (len > MAX_ITEMS) parts.push("... " + (len - MAX_ITEMS) + " more items");
      var prefix = Array.isArray(v) ? (name && name !== "Array" ? name + "(" + len + ") " : "") : name + "(" + len + ") ";
      return wrap(prefix + "[ ", parts, " ]", indent);
    }

    var keys = [];
    try { keys = Object.keys(v).concat(Object.getOwnPropertySymbols(v).filter(function (s) { return Object.prototype.propertyIsEnumerable.call(v, s); })); } catch (e) {}
    for (var k = 0; k < keys.length && k < MAX_ITEMS; k++) {
      var val;
      try { val = v[keys[k]]; } catch (e) { val = "[Getter threw]"; }
      parts.push(keyText(keys[k]) + ": " + next(val));
    }
    if (keys.length > MAX_ITEMS) parts.push("... " + (keys.length - MAX_ITEMS) + " more properties");
    var label = name === null ? "[Object: null prototype] " : name && name !== "Object" ? name + " " : "";
    return wrap(label + "{ ", parts, " }", indent);
  }

  return function (value) {
    return inspect(value, 0, [], 0, true);
  };
})();

function __formatArgs(args) {
  args = Array.prototype.slice.call(args);
  var out = [];
  if (typeof args[0] === "string" && args[0].indexOf("%") !== -1) {
    var fmt = args.shift();
    out.push(fmt.replace(/%([sdifoOjc%])/g, function (m, t) {
      if (t === "%") return "%";
      if (args.length === 0) return m;
      var a = args.shift();
      switch (t) {
        case "s": return typeof a === "string" ? a : typeof a === "bigint" ? a + "n" : typeof a === "object" && a !== null ? __inspect(a) : String(a);
        case "d": return typeof a === "bigint" ? a + "n" : __inspect(Number(a));
        case "i": return typeof a === "bigint" ? a + "n" : String(parseInt(a, 10));
        case "f": return String(parseFloat(a));
        case "c": return "";
        default: return __inspect(a);
      }
    }));
  }
  for (var i = 0; i < args.length; i++) out.push(__inspect(args[i]));
  return out.join(" ");
}

function __installConsole(emit) {
  var groupDepth = 0;
  var counts = {};
  var timers = {};
  function line(level, text) {
    if (groupDepth > 0) {
      var pad = new Array(groupDepth + 1).join("  ");
      text = pad + String(text).split("\n").join("\n" + pad);
    }
    emit(level, text);
  }
  function logger(level) {
    return function () { line(level, __formatArgs(arguments)); };
  }
  function now() { return typeof performance !== "undefined" ? performance.now() : Date.now(); }
  function ms(t) { return (t < 1 ? t.toFixed(3) : t < 10 ? t.toFixed(2) : t.toFixed(1)).replace(/\.?0+$/, "") + "ms"; }

  function table(data, columns) {
    if (data === null || typeof data !== "object") return console.log(data);
    var rows = [];
    var cols = [];
    var hasValues = false;
    var entries = data instanceof Map ? Array.from(data.entries()) : Object.keys(data).map(function (k) { return [k, data[k]]; });
    entries.forEach(function (e) {
      var row = { "(index)": String(e[0]) };
      var v = e[1];
      if (v !== null && typeof v === "object") {
        Object.keys(v).forEach(function (k) {
          if (columns && columns.indexOf(k) === -1) return;
          if (cols.indexOf(k) === -1) cols.push(k);
          row[k] = typeof v[k] === "string" ? "'" + v[k] + "'" : __inspect(v[k]);
        });
      } else {
        hasValues = true;
        row.Values = typeof v === "string" ? "'" + v + "'" : __inspect(v);
      }
      rows.push(row);
    });
    var header = ["(index)"].concat(cols, hasValues ? ["Values"] : []);
    var width = header.map(function (h) {
      return rows.reduce(function (w, r) { return Math.max(w, String(r[h] === undefined ? "" : r[h]).length); }, h.length) + 2;
    });
    function cell(s, w) {
      s = String(s);
      var left = Math.floor((w - s.length) / 2);
      return new Array(left + 1).join(" ") + s + new Array(w - s.length - left + 1).join(" ");
    }
    function rule(l, m, r) { return l + width.map(function (w) { return new Array(w + 1).join("─"); }).join(m) + r; }
    var outLines = [rule("┌", "┬", "┐"), "│" + header.map(function (h, i) { return cell(h, width[i]); }).join("│") + "│", rule("├", "┼", "┤")];
    rows.forEach(function (r) {
      outLines.push("│" + header.map(function (h, i) { return cell(r[h] === undefined ? "" : r[h], width[i]); }).join("│") + "│");
    });
    outLines.push(rule("└", "┴", "┘"));
    line("log", outLines.join("\n"));
  }

  var c = console;
  c.log = logger("log");
  c.debug = logger("log");
  c.info = logger("info");
  c.warn = logger("warn");
  c.error = logger("error");
  c.dir = function (v) { line("log", __inspect(v)); };
  c.dirxml = c.log;
  c.table = table;
  c.trace = function () {
    var msg = __formatArgs(arguments);
    var stack = (new Error().stack || "").split("\n").slice(2).filter(function (l) { return !/^\s*at .*(blob:|name=__runner__)/.test(l); }).join("\n");
    if (typeof __cleanText === "function") stack = __cleanText(stack);
    line("error", "Trace" + (msg ? ": " + msg : "") + (stack ? "\n" + stack : ""));
  };
  c.assert = function (ok) {
    if (ok) return;
    var rest = Array.prototype.slice.call(arguments, 1);
    line("error", "Assertion failed" + (rest.length ? ": " + __formatArgs(rest) : ""));
  };
  c.count = function (label) {
    label = label === undefined ? "default" : String(label);
    counts[label] = (counts[label] || 0) + 1;
    line("log", label + ": " + counts[label]);
  };
  c.countReset = function (label) { counts[label === undefined ? "default" : String(label)] = 0; };
  c.time = function (label) {
    label = label === undefined ? "default" : String(label);
    if (label in timers) return line("warn", "Timer '" + label + "' already exists");
    timers[label] = now();
  };
  c.timeLog = function (label) {
    label = label === undefined ? "default" : String(label);
    if (!(label in timers)) return line("warn", "Timer '" + label + "' does not exist");
    var extra = Array.prototype.slice.call(arguments, 1);
    line("log", label + ": " + ms(now() - timers[label]) + (extra.length ? " " + __formatArgs(extra) : ""));
  };
  c.timeEnd = function (label) {
    label = label === undefined ? "default" : String(label);
    if (!(label in timers)) return line("warn", "Timer '" + label + "' does not exist");
    line("log", label + ": " + ms(now() - timers[label]));
    delete timers[label];
  };
  c.group = c.groupCollapsed = function () {
    if (arguments.length) line("log", __formatArgs(arguments));
    groupDepth++;
  };
  c.groupEnd = function () { if (groupDepth > 0) groupDepth--; };
}
`;
