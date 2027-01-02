// Fixes for bugs in @vivari/core 1.14.2, as [text, replacement] pairs for
// prepare-vivari.mjs. A text that is not there exactly once fails the build.
import { withNodeMethods } from "./vivari-console.mjs";
import { createTypedLine, sourceLine, uncaughtText, userStack } from "./vivari-tty.mjs";

const raw = String.raw;
const SERVER_ERROR = raw`						} catch (e) {
							const msg = "Internal Server Error\n\n" + (e && e.stack || e) + "\n";`;
const CLEAN_SERVER_ERROR = SERVER_ERROR.replace(
  "(e && e.stack || e)",
  "userStack(e && e.stack || e)",
);
const INSIDE_HARNESS =
  "const parent = testStorage.getStore() || lazyBootstrapRoot();\n\t\t\t";
const OUTSIDE_HARNESS = `let parent = testStorage.getStore();
\t\t\tif (!parent || parent === reporterScope || parent.finished) parent = lazyBootstrapRoot();
\t\t\t`;

/** process-worker-*.js: every program of the VM runs in one. */
export const WORKER = [
  // util.promisify(execFile) gives a string, not { stdout, stderr }, and Next.js can't
  // find its compiler.
  [
    `\tconst notImplemented = (name) => () => {\n\t\tthrow new Error("child_process."`,
    `\tfor (const fn of [exec, execFile]) fn[Symbol.for("nodejs.util.promisify.custom")] = (...args) => {
\t\tlet child;
\t\tconst promise = new Promise((resolve, reject) => {
\t\t\tchild = fn(...args, (err, stdout, stderr) => err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr }));
\t\t});
\t\treturn Object.assign(promise, { child });
\t};
\tconst notImplemented = (name) => () => {\n\t\tthrow new Error("child_process."`,
  ],

  // console.table, group, time and count did nothing.
  [
    "function createConsole(process, util, passthrough) {\n",
    `${withNodeMethods}
function createConsole(...args) {
\treturn withNodeMethods(createVivariConsole(...args), args[1]);
}
function createVivariConsole(process, util, passthrough) {\n`,
  ],

  // --- Errors: without Vivari's own frames, with the line they come from -------------
  [
    "function formatUncaught(err) {\n",
    `${userStack}
${sourceLine}
${uncaughtText}
let readUserFile = () => "";
function formatUncaught(err) {\n`,
  ],
  [
    `const msg = formatUncaught(e) + "\\n";`,
    `const msg = uncaughtText(formatUncaught(e), readUserFile) + "\\n";`,
  ],
  [
    "if (value instanceof Error) return value.stack || ",
    "if (value instanceof Error) return value.stack && userStack(value.stack) || ",
  ],
  // A syntax error named no line, and V8 doesn't tell: Sucrase's parser does.
  [
    "function compileWrapper(params, body, filename, wantAsync) {\n",
    `function syntaxError(err, filename, source) {
\tconst transforms = /\\.[cm]?tsx?$/.test(filename) ? ["typescript"] : [];
\tif (/x$/.test(filename)) transforms.push("jsx");
\tlet loc = {};
\ttry {
\t\tKu(source, { transforms, disableESTransforms: true });
\t} catch (e) {
\t\tloc = e.loc || loc;
\t}
\t// Node has no decorators either, but it says where the first one is.
\tconst decorator = /^[ \\t]*@[A-Za-z_$]/m.exec(source);
\tif (!loc.line && decorator && /Invalid or unexpected token/.test(err.message)) {
\t\tloc = { line: source.slice(0, decorator.index).split("\\n").length, column: decorator[0].length - 1 };
\t\terr.message += " (Node.js does not support decorators)";
\t}
\tconst where = loc.line ? sourceLine(filename, loc.line, loc.column, () => source) : filename + "\\n\\n";
\terr.stack = where + "SyntaxError: " + err.message;
\treturn err;
}
function compileWrapper(params, body, filename, wantAsync) {\n`,
  ],
  [
    `\t\t\t\te2.message += \` (while compiling \${filename} [esm])\`;\n\t\t\t\tthrow e2;`,
    `\t\t\t\tthrow syntaxError(e2, filename, providedSource ?? fs.readFileSync(filename, "utf8"));`,
  ],
  [
    `\t\t\t\terr.message += \` (while compiling \${filename} [cjs])\`;\n\t\t\t\tthrow err;`,
    `\t\t\t\tthrow syntaxError(err, filename, providedSource ?? fs.readFileSync(filename, "utf8"));`,
  ],
  // A Python server's error page, and the same in the terminal.
  ...[
    `\t\t\t\t\t\t\tsres.end(sreq.method === "HEAD" ? void 0 : body);\n`,
    "\t\t\t\t\t\t\tpersist(workdir, tracker);\n",
  ].map((before) => [before + SERVER_ERROR, before + CLEAN_SERVER_ERROR]),
  ["detail = e && e.stack || String(e);", "detail = userStack(e && e.stack || e);"],
  // A second test() found the harness's own scope: without a real AsyncLocalStorage it
  // stays set.
  ...["const subtest = parent", "parent.createHook("].map((after) => [
    INSIDE_HARNESS + after,
    OUTSIDE_HARNESS + after,
  ]),
  [
    "\tModule.runMain = (entry) => moduleSystem.runMain(entry);\n",
    `\tModule.runMain = (entry) => moduleSystem.runMain(entry);
\treadUserFile = (file) => fs.readFileSync(file, "utf8");\n`,
  ],

  // --- Typed input: whole lines, shown and editable, as a terminal gives them --------
  // Programs got every key as it was typed, and nothing showed it.
  [
    "function makeLineReader(read, echo) {\n",
    `${createTypedLine}
let editLine = null;
const typedLines = [];
/** Whether what comes in is typed into the terminal, to a program that reads lines. */
function isTyping() {
\tconst { stdin, env } = process;
\treturn env.VV_TTY === "1" && !!stdin && stdin.isTTY && !stdin.isRaw;
}
function type(text) {
\teditLine ??= createTypedLine((t) => {
\t\tif (globalThis.__vvEcho !== false || t === "\\n") process.stderr.write(t);
\t});
\ttypedLines.push(...editLine(text));
}
/** Waits for the next line; null is the end of the input. */
function readTyped() {
\twhile (!typedLines.length) {
\t\tlet text;
\t\ttry {
\t\t\ttext = globalThis.__ocReadStdin();
\t\t} catch (e) {
\t\t\tif (e && e.code === "EINTR" && editLine) editLine.reset();
\t\t\tthrow e;
\t\t}
\t\tif (text == null) return null;
\t\ttype(text);
\t}
\treturn typedLines.shift();
}
function makeLineReader(read, echo) {
\tif (echo && isTyping()) return () => {
\t\tconst line = readTyped();
\t\treturn line === null ? null : line.replace(/\\n$/, "");
\t};\n`,
  ],
  [
    "\t\t\tstdin.push(icrnl(buf));\n",
    `\t\t\tif (!isTyping()) {
\t\t\t\tstdin.push(icrnl(buf));
\t\t\t\tcontinue;
\t\t\t}
\t\t\ttype(buf.toString());
\t\t\tfor (const line of typedLines.splice(0)) if (!stdin.readableEnded && !stdin._readableState.ended) stdin.push(line === null ? null : Buffer.from(line));\n`,
  ],
  // What a program doesn't read goes back to the shell, see "typed ahead" below.
  [
    "\tconst stdin = new stream.Readable({ read() {} });\n\tstdin.fd = 0;\n",
    `\tconst stdin = new stream.Readable({ read() {} });
\tstdin.fd = 0;
\tconst usedStdin = () => tty && postRaw && postRaw({ type: "stdin-used" });
\tstdin.read = (size) => {
\t\tconst chunk = stream.Readable.prototype.read.call(stdin, size);
\t\tif (chunk !== null) usedStdin();
\t\treturn chunk;
\t};\n`,
  ],
  [
    "\tdrainStdin = () => {\n",
    "\tdrainStdin = () => {\n\t\tif (stdinQueue.length && (rawTaps.size || stdin.readableFlowing)) usedStdin();\n",
  ],
  [
    "\t\t\t\tcp.exitCode = m.signal ? null : m.code | 0;\n",
    "\t\t\t\tcp.exitCode = m.signal ? null : m.code | 0;\n\t\t\t\tcp._vvStdinUsed = m.stdinUsed;\n",
  ],
  // Without an output readline shows nothing itself, so the terminal has to.
  [
    "if (input.setRawMode) input.setRawMode(true);",
    "if (input.setRawMode && opts.output) input.setRawMode(true);",
  ],
  // These were also kept for the first synchronous read, see handleReadStdin.
  [
    "\tglobalThis.__ocReadStdin = () => {\n",
    "\tglobalThis.__ocReadStdin = () => {\n\t\tdispatchStdin = () => {};\n",
  ],
  // fs.readFileSync(0) and fs.readSync(0, …).
  [
    "\tconst sys = {\n\t\t...rawSys,\n",
    `\tlet unread = new Uint8Array(0);
\tconst sys = {
\t\t...rawSys,
\t\tfdRead: (fd, length, at) => {
\t\t\tif (fd !== 0) return rawSys.fdRead(fd, length, at);
\t\t\tif (!unread.length) unread = textEncoder.encode((isTyping() ? readTyped() : globalThis.__ocReadStdin()) ?? "");
\t\t\tconst chunk = unread.subarray(0, length);
\t\t\tunread = unread.subarray(length);
\t\t\treturn chunk;
\t\t},\n`,
  ],
  [
    "\t\t\t\t\ttotal += chunk.length;\n\t\t\t\t}\n\t\t\t\treturn total;",
    "\t\t\t\t\ttotal += chunk.length;\n\t\t\t\t\tif (fd === 0) break;\n\t\t\t\t}\n\t\t\t\treturn total;",
  ],
  [
    "\t\treadFileUtf8(path) {\n",
    `\t\treadFileUtf8(path) {
\t\t\tif (path === 0) {
\t\t\t\tconst parts = [];
\t\t\t\tfor (let part; (part = sys.fdRead(0, 65536)).length;) parts.push(...part);
\t\t\t\treturn textDecoder.decode(new Uint8Array(parts));
\t\t\t}\n`,
  ],

  // --- Python --------------------------------------------------------------------------
  [
    `\ttry {
\t\tpyodide.setStdin({
\t\t\tstdin: () => {
\t\t\t\tconst chunk = read();
\t\t\t\treturn chunk == null || chunk === "" ? null : chunk;
\t\t\t},`,
    `\tpyodide.runPython(PYTHON_SETUP);
\tconst readLine = isTyping() ? makeLineReader(null, true) : null;
\ttry {
\t\tpyodide.setStdin({
\t\t\tstdin: () => {
\t\t\t\tif (!readLine) return read() || null;
\t\t\t\tconst line = readLine();
\t\t\t\treturn line === null ? null : line + "\\n";
\t\t\t},`,
  ],
  [
    "function installStdin(pyodide, readStdin) {\n",
    `const PYTHON_SETUP = ${JSON.stringify(raw`
import asyncio, builtins, getpass, js, time
# sys.exit() and Ctrl+C are reported by what runs the file, not once more from here.
loop = asyncio.get_event_loop()
loop._system_exit_handler = lambda code: None
loop._keyboard_interrupt_handler = lambda: None
def ask(prompt="Password: ", stream=None, **_):
    js.__vvEcho = False
    try:
        return builtins.input(prompt)
    finally:
        js.__vvEcho = True
getpass.getpass = ask
# One long sleep could not be interrupted.
def _vv_sleep(seconds, sleep=time.sleep, now=time.monotonic):
    if seconds < 0.05:
        return sleep(seconds)
    end = now() + seconds
    while (left := end - now()) > 0:
        sleep(min(left, 0.05))
time.sleep = _vv_sleep
del asyncio, getpass, time, loop, ask, _vv_sleep
`)};
function installStdin(pyodide, readStdin) {\n`,
  ],
  // A traceback came with Pyodide's own frames above the user's and a JavaScript stack
  // below the message.
  [
    "\tconst msg = e && e.message || String(e);\n\tconst last = msg",
    `\tconst msg = (e && e.message || String(e))
\t\t.replace(/\\n\\n    at [\\s\\S]*$/, "\\n")
\t\t.replace(/^  File "[^"]*\\/_pyodide\\/.*\\n(?:    .*\\n)*|^  File "<exec>", line \\d+, in _vv_.*\\n/gm, "");
\tconst last = msg`,
  ],
  [
    // biome-ignore lint/suspicious/noTemplateCurlyInString: Vivari's text.
    "pyodide.runPython(`import sys; sys.argv = ${JSON.stringify(argv || [filename])}`);",
    `pyodide.runPython(\`import sys; sys.argv = \${JSON.stringify(argv || [filename])}\`);
\t\t\tif (filename.startsWith("/") && !moduleName) pyodide.globals.set("__file__", filename);`,
  ],
  // Without JSPI (Chrome before 137, Firefox, Safari) Pyodide's asyncio.run() fails: its
  // loop is the browser's. Python's own loop works, as long as nothing waits for the
  // browser itself.
  [
    "_vv_asyncio.run = _vv_run\n`;",
    `${raw`
import time as _vv_time
from asyncio import base_events as _vv_base, events as _vv_events
from pyodide.ffi import can_run_sync as _vv_can_run_sync


class _VvSelector:
    def __init__(self, loop):
        self._loop = loop

    def select(self, timeout):
        if timeout is None:
            raise RuntimeError(
                "asyncio.run() waits for something only the browser can deliver, such "
                "as a network request, and this browser cannot do that inside it. "
                "Write 'await main()' instead of 'asyncio.run(main())'."
            )
        # In steps, for Ctrl+C: its handler puts something in _ready.
        end = _vv_time.monotonic() + timeout
        while not self._loop._ready and (left := end - _vv_time.monotonic()) > 0:
            _vv_time.sleep(min(left, 0.05))
        return []


class _VvLoop(_vv_base.BaseEventLoop):
    def __init__(self):
        super().__init__()
        self._selector = _VvSelector(self)

    def _process_events(self, events):
        pass

    def _write_to_self(self):
        pass


def _vv_run(main, *, debug=None, loop_factory=None):
    if _vv_can_run_sync():
        return _vv_real_run(main, debug=debug, loop_factory=loop_factory)
    outer = _vv_events._get_running_loop()
    if isinstance(outer, _VvLoop):
        raise RuntimeError("asyncio.run() cannot be called from a running event loop")
    # The file itself runs as a task of the browser's loop.
    task = _vv_asyncio.tasks._swap_current_task(outer, None) if outer else None
    _vv_events._set_running_loop(None)
    try:
        with _vv_asyncio.Runner(debug=debug, loop_factory=_VvLoop) as runner:
            return runner.run(main)
    finally:
        _vv_events.set_event_loop(outer)
        _vv_events._set_running_loop(outer)
        if outer:
            _vv_asyncio.tasks._swap_current_task(outer, task)


_vv_asyncio.run = _vv_run
`.slice(1)}\`;`,
  ],
];

/** sh: what is typed while a command runs. */
const SHELL_TYPED_AHEAD = raw`
  const lines = (s) => s.match(/[^\\r\\n]*[\\r\\n]|[^\\r\\n]+/g) || [];
  let running = null;  // the command that gets what is typed
  let sent = [];       // what it got
  const ahead = [];    // what nobody has read yet
  const hand = (typed) => {
    if (!running) { ahead.push(...typed); return; }
    sent.push(...typed);
    for (const l of typed) try { fd0(running).write(Buffer.from(l)); } catch (e) {}
  };
  onJob = (child) => {
    running = child;
    sent = [];
    if (!child) return;
    const over = () => {
      if (running !== child) return;
      running = null;
      ahead.unshift(...sent.slice(child._vvStdinUsed || 0));
    };
    child.on('exit', over);
    child.on('error', over);
    hand(ahead.splice(0));
  };
`;

/** kernel-worker-*.js: starts the programs and holds the source of sh, node and others. */
export const KERNEL = [
  // bun --watch said nothing when its program ended, so nobody could tell a crashed
  // server from a slow one. Now it says what node --watch says.
  [
    "      onRunEnd: null,\n      onRestart: null,",
    `      onRunEnd: (code) => err((code === 0 ? 'Completed' : 'Failed') + " running '" + target + "'. Waiting for file changes before restarting..."),
      onRestart: null,`,
  ],
  // An error after a top-level await vanished and the program ended well.
  [
    "\n  Module.runMain(abs);\n}\n`",
    `
  const main = Module.runMain(abs);
  if (main && typeof main.then === 'function') main.then(undefined, (e) => {
    if (!e || e.__processExit === undefined) globalThis.__ocRaiseUncaught(e, 'unhandledRejection');
  });
}
\``,
  ],
  // What came before a program's first synchronous read was lost: keys typed while Python
  // loads, and everything in `echo x | python main.py`.
  [
    "\thandleReadStdin(proc) {\n\t\tproc.syncStdin = true;\n",
    `\thandleReadStdin(proc) {
\t\tif (!proc.syncStdin) {
\t\t\tconst sent = proc.stdinSent || [];
\t\t\tproc.stdinSent = null;
\t\t\tproc.stdinQueue = sent.filter((chunk) => chunk != null);
\t\t\tif (proc.stdinQueue.length < sent.length) proc.stdinEnded = true;
\t\t}
\t\tproc.syncStdin = true;\n`,
  ],
  [
    '\t\treturn this.postToProc(pid | 0, {\n\t\t\ttype: "stdin",\n',
    // A program that reads the other way never asks for these: the last 1000 will do.
    `\t\tif (proc) {
\t\t\tif (chunk != null) proc.stdinGot = (proc.stdinGot || 0) + 1;
\t\t\tproc.stdinSent = proc.stdinSent || [];
\t\t\tproc.stdinSent.push(chunk);
\t\t\tif (proc.stdinSent.length > 1000) proc.stdinSent.shift();
\t\t}
\t\treturn this.postToProc(pid | 0, {\n\t\t\ttype: "stdin",\n`,
  ],
  // What was typed ahead, while a command ran, was lost: the shell hands it to the
  // command, which often ends without reading it. Now it learns how much was used.
  [
    "\t\tif (proc && proc.syncStdin) {\n",
    "\t\tif (proc && proc.syncStdin) {\n\t\t\tif (chunk != null) proc.stdinGot = (proc.stdinGot || 0) + 1;\n",
  ],
  [
    "\t\t\t\tawaiting: (m) => this.handleAwaiting(pid, m),\n",
    `\t\t\t\tawaiting: (m) => this.handleAwaiting(pid, m),
\t\t\t\t"stdin-used": () => {
\t\t\t\t\tconst proc = this.procs.get(pid);
\t\t\t\t\tif (proc && !proc.syncStdin) proc.stdinSent = [];
\t\t\t\t},\n`,
  ],
  [
    `\t\tthis.procs.get(childPid).onExit = (res) => {
\t\t\tconst p = this.procs.get(parentPid);
\t\t\tif (p && p.handle && p.handle.postMessage) try {
\t\t\t\tp.handle.postMessage({
\t\t\t\t\ttype: "child-exit",\n`,
    `\t\tconst child = this.procs.get(childPid);
\t\tchild.onExit = (res) => {
\t\t\tconst p = this.procs.get(parentPid);
\t\t\tconst unread = (child.syncStdin ? child.stdinQueue : child.stdinSent) || [];
\t\t\tif (p && p.handle && p.handle.postMessage) try {
\t\t\t\tp.handle.postMessage({
\t\t\t\t\ttype: "child-exit",
\t\t\t\t\tstdinUsed: (child.stdinGot || 0) - unread.filter((chunk) => chunk != null).length,\n`,
  ],
  ["\nlet currentKill = null;\n", "\nlet currentKill = null;\nlet onJob = () => {};\n"],
  ["    currentChild = child;\n", "    currentChild = child;\n    onJob(child);\n"],
  [
    "    currentChild = children[0];\n",
    "    currentChild = children[0];\n    onJob(currentChild);\n",
  ],
  [
    "  const drain = async () => {\n    if (busy) return;\n",
    `${SHELL_TYPED_AHEAD}
  const drain = async () => {\n    if (busy) return;\n`,
  ],
  [
    "    busy = false;\n    prompt();\n",
    "    busy = false;\n    prompt();\n    onInput(ahead.splice(0).join(''));\n",
  ],
  [
    raw`    if (currentChild) {
      if (s.indexOf('\\x03') !== -1) { if (currentKill) currentKill('SIGINT'); else { try { currentChild.kill('SIGINT'); } catch (e) {} } }
      else { const sink = fd0(currentChild); if (sink) { try { sink.write(buf); } catch (e) {} } }
      return;
    }
    for (let i = 0; i < s.length; i++) {
`,
    raw`    if (busy && s.indexOf('\\x03') !== -1) {
      // As in a terminal, this drops what was typed ahead too.
      ahead.length = 0;
      sent.fill('');
      if (currentKill) currentKill('SIGINT'); else process.stdout.write('^C\\n');
    } else if (busy) hand(lines(s));
    else onInput(s);
  });
  function onInput(s) {
    for (let i = 0; i < s.length; i++) {
`,
  ],
  ["{ submit(); }", "{ ahead.push(...lines(s.slice(i + 1))); submit(); return; }"],
  [
    "if (pos === line.length) process.stdout.write(ch); else redraw();\n      }\n    }\n  });\n}\n",
    "if (pos === line.length) process.stdout.write(ch); else redraw();\n      }\n    }\n  }\n}\n",
  ],
  ['\t\tHOME: "/",\n', "\t\tHOME: dir,\n"],
  [
    "const dir = args[0] || process.env.HOME || '/';",
    "const dir = (args[0] || '~').replace(/^~(?=[/]|$)/, process.env.HOME || '/');",
  ],
];

const FRAME_PORTS = `
// Which server a preview frame shows. Its address doesn't say so (see chobitsu.js), and
// the worker forgets: the cache doesn't.
const FRAME_PORTS_KEY = "https://vv.config/frame-ports";
const framePorts = new Map();
let framePortsLoaded = null;
function loadFramePorts() {
  return (framePortsLoaded ??= caches
    .open(KEEP_PREFIX_CACHE)
    .then((cache) => cache.match(FRAME_PORTS_KEY))
    .then((hit) => (hit ? hit.json() : []))
    .then((list) => {
      for (const [id, port, kernel] of list) {
        if (!framePorts.has(id)) framePorts.set(id, port);
        if (kernel && !frameKernel.has(id)) rememberFrame(id, kernel);
      }
    })
    .catch(() => {}));
}
async function rememberFramePort(id, port) {
  await loadFramePorts();
  framePorts.set(id, port);
  for (const old of framePorts.keys()) {
    if (framePorts.size <= 200) break;
    framePorts.delete(old);
  }
  const list = [...framePorts].map(([id, port]) => [id, port, frameKernel.get(id)]);
  const cache = await caches.open(KEEP_PREFIX_CACHE);
  await cache.put(FRAME_PORTS_KEY, new Response(JSON.stringify(list)));
}
/** A frame of a previewed page opens a root path: that means its own server's. */
async function frameNavigation(event, url) {
  await loadFramePorts();
  let from = event.clientId;
  if (!framePorts.has(from)) {
    const ref = stripHash(event.request.referrer);
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    from = clients.find((c) => framePorts.has(c.id) && stripHash(c.url) === ref)?.id;
  }
  if (!from) return fetch(event.request);
  if (frameKernel.has(from)) rememberFrame(event.resultingClientId, frameKernel.get(from));
  return toPreview(framePorts.get(from), url);
}
function toPreview(port, url) {
  return new Response(null, {
    status: 307,
    headers: {
      Location: "/preview/" + port + url.pathname + url.search,
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
`;

/** sw.js: answers for the previewed pages. */
export const SERVICE_WORKER = [
  [
    '  let outBody = resp.body ?? "";\n',
    `  let outBody = resp.body ?? "";
  if (typeof outBody === "string" && resp.bodyEncoding !== "base64") {
    const guarded = loopGuard.guardResponse(outBody, respHeaders.get("content-type"), path);
    if (guarded !== outBody) respHeaders.delete("content-length");
    outBody = guarded;
  }\n`,
  ],
  // A previewed page's address doesn't name its port (see chobitsu.js), so what it asks
  // for can look like a file of this site: only our own folders go around Vivari.
  [
    raw`  if (/(^|\/)vendor\//.test(url.pathname)) return;`,
    raw`  if (/^\/vendor\/(npm-pack|pyodide|sqlite|vivari)\b/.test(url.pathname)) return;`,
  ],
  ['  if (url.pathname.startsWith("/packages/")) return;\n', ""],
  [
    '  if (url.pathname === "/devtools-host.html" || url.pathname.startsWith("/devtools/")) return;\n',
    "",
  ],
  [
    '  if (url.pathname.startsWith("/@fs/") && !referrerIsPreview(event.request.referrer)) return;\n',
    "",
  ],
  ["  if (referrerIsOwnDevModule(event.request.referrer)) return;\n", ""],
  [
    "const isPreviewClient = (c) => c.url.includes(PREVIEW_MARKER);",
    "const isPreviewClient = (c) => c.url.includes(PREVIEW_MARKER) || framePorts.has(c.id);",
  ],
  // Previewed pages may show images from other sites. "require-corp" blocks most of
  // them; "credentialless" doesn't, but Safari would refuse the whole page with it.
  [
    'respHeaders.set("Cross-Origin-Embedder-Policy", "require-corp");',
    'respHeaders.set("Cross-Origin-Embedder-Policy", / Chrome\\//.test(navigator.userAgent) ? "credentialless" : "require-corp");',
  ],
  // After history.pushState() the preview left for the real site on a reload, a link or
  // a form, and its requests went there too.
  ["\nasync function routeByClient(", `${FRAME_PORTS}\nasync function routeByClient(`],
  [
    "    event.respondWith(handlePreview(event, port, { full, stripped, kernel }));\n",
    `    if (event.request.mode === "navigate" && event.resultingClientId)
      event.waitUntil(rememberFramePort(event.resultingClientId, port));
    event.respondWith(handlePreview(event, port, { full, stripped, kernel }));\n`,
  ],
  [
    '  if (event.request.mode === "navigate") return;\n\n  event.respondWith(routeByClient',
    `  if (event.request.mode === "navigate") {
    // This site has no frames of its own.
    if (event.request.destination === "iframe") event.respondWith(frameNavigation(event, url));
    return;
  }

  event.respondWith(routeByClient`,
  ],
  [
    "  const m = clientUrl.match(/\\/preview\\/(\\d+)\\//);\n  if (!m) return passThrough(event, url);\n",
    raw`  await loadFramePorts();
  const m = framePorts.has(id) ? [null, framePorts.get(id)] : clientUrl.match(/\/preview\/(\d+)\//);
  if (!m) return passThrough(event, url);
  // A web worker is known by its address alone, so that one keeps the port.
  if (/worker$/.test(event.request.destination)) return toPreview(m[1], url);
`,
  ],
];
