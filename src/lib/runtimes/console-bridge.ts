/** Injected first into every preview document: forwards console.* calls and
 * uncaught errors to the parent window, which shows them in the Console tab. */
export const CONSOLE_BRIDGE = `
(function () {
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

  function post(level, args) {
    try {
      window.parent.postMessage(
        {
          __playgroundConsole: true,
          level: level,
          message: Array.prototype.map.call(args, serialize).join(" "),
        },
        "*"
      );
    } catch (e) {
      /* ignore */
    }
  }

  ["log", "info", "warn", "error", "debug"].forEach(function (level) {
    var original = console[level] ? console[level].bind(console) : function () {};
    console[level] = function () {
      post(level === "debug" ? "log" : level, arguments);
      original.apply(console, arguments);
    };
  });

  window.addEventListener("error", function (event) {
    post("error", [event.error ? event.error : event.message]);
  });
  window.addEventListener("unhandledrejection", function (event) {
    post("error", ["Uncaught (in promise) " + serialize(event.reason)]);
  });
})();
`;
