/** Gives the console of Vivari's programs what it leaves out: table, group, time and
 * count, as Node prints them. prepare-vivari.mjs writes this function into Vivari's
 * worker as text, so it can't use anything from outside itself. */
export function withNodeMethods(console, util) {
  let indent = "";
  const timers = new Map();
  const counts = new Map();
  const print =
    (write) =>
    (...args) =>
      indent ? write(util.format(...args).replace(/^/gm, indent)) : write(...args);
  const log = print(console.log);
  const error = print(console.error);

  const elapsed = (method, label, rest) => {
    if (!timers.has(label))
      return error(`Warning: No such label '${label}' for console.${method}()`);
    const ms = performance.now() - timers.get(label);
    const time =
      ms >= 1000 ? `${(ms / 1000).toFixed(3)}s` : `${Number(ms.toPrecision(3))}ms`;
    log("%s", `${label}: ${time}`, ...rest);
  };
  const group = (...args) => {
    if (args.length) log(...args);
    indent += "  ";
  };

  const isPlain = (v) => v === null || typeof v !== "object";
  const cell = (v) =>
    util.inspect(v, {
      depth: !isPlain(v) && !Array.isArray(v) && Object.keys(v).length > 2 ? -1 : 0,
      maxArrayLength: 3,
      breakLength: Number.POSITIVE_INFINITY,
    });
  const table = (data, only) => {
    if (isPlain(data)) return log(data);
    let entries = Object.entries(data);
    const index =
      data instanceof Map || data instanceof Set ? "(iteration index)" : "(index)";
    if (data instanceof Map)
      entries = [...data].map(([k, v], i) => [i, { Key: k, Values: v }]);
    if (data instanceof Set) entries = [...data].map((v, i) => [i, v]);
    const keys = new Set(
      only ?? entries.flatMap(([, row]) => (isPlain(row) ? [] : Object.keys(row))),
    );
    const values = entries.some(([, row]) => isPlain(row)) ? ["Values"] : [];
    const lines = [
      [index, ...keys, ...values],
      ...entries.map(([at, row]) => [
        String(at),
        ...[...keys].map((k) =>
          !isPlain(row) && Object.hasOwn(row, k) ? cell(row[k]) : "",
        ),
        ...values.map(() => (isPlain(row) ? cell(row) : "")),
      ]),
    ];
    const widths = lines[0].map(
      (_, i) => lines.reduce((w, l) => Math.max(w, l[i].length), 0) + 2,
    );
    const rule = (left, middle, right) =>
      left + widths.map((w) => "─".repeat(w)).join(middle) + right;
    const [head, ...body] = lines.map(
      (l) => `│${l.map((c, i) => ` ${c.padEnd(widths[i] - 1)}`).join("│")}│`,
    );
    log(
      [rule("┌", "┬", "┐"), head, rule("├", "┼", "┤"), ...body, rule("└", "┴", "┘")].join(
        "\n",
      ),
    );
  };

  return Object.assign(console, {
    log,
    info: log,
    debug: log,
    dirxml: log,
    dir: (v, options) => log(util.inspect(v, { customInspect: false, ...options })),
    warn: error,
    error,
    trace: print(console.trace),
    assert: (ok, ...args) => {
      if (ok) return;
      if (typeof args[0] === "string") args[0] = `Assertion failed: ${args[0]}`;
      else args.unshift("Assertion failed");
      error(...args);
    },
    time: (label = "default") => void timers.set(label, performance.now()),
    timeLog: (label = "default", ...rest) => elapsed("timeLog", label, rest),
    timeEnd: (label = "default") => {
      elapsed("timeEnd", label, []);
      timers.delete(label);
    },
    count: (label = "default") => {
      counts.set(label, (counts.get(label) ?? 0) + 1);
      log(`${label}: ${counts.get(label)}`);
    },
    countReset: (label = "default") => void counts.delete(label),
    group,
    groupCollapsed: group,
    groupEnd: () => {
      indent = indent.slice(2);
    },
    table,
  });
}
