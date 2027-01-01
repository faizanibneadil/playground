// Fixes for bugs in @vivari/core 1.14.2, as [text, replacement] pairs for
// prepare-vivari.mjs. A text that is not there exactly once fails the build.
import { withNodeMethods } from "./vivari-console.mjs";
import { createTypedLine, sourceLine, uncaughtText, userStack } from "./vivari-tty.mjs";

const raw = String.raw;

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

/** kernel-worker-*.js: starts the programs and holds the source of sh, node and others. */
export const KERNEL = [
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
\t\t\tproc.stdinSent = proc.stdinSent || [];
\t\t\tproc.stdinSent.push(chunk);
\t\t\tif (proc.stdinSent.length > 1000) proc.stdinSent.shift();
\t\t}
\t\treturn this.postToProc(pid | 0, {\n\t\t\ttype: "stdin",\n`,
  ],
  ['\t\tHOME: "/",\n', "\t\tHOME: dir,\n"],
  [
    "const dir = args[0] || process.env.HOME || '/';",
    "const dir = (args[0] || '~').replace(/^~(?=[/]|$)/, process.env.HOME || '/');",
  ],
];

const FRAME_PORTS = `
// Which server a preview frame shows. Its address stops saying so once the page calls
// history.pushState("/about"), and the worker forgets: the cache doesn't.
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
  framePorts.set(id, port);
  await loadFramePorts();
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
  return new Response(null, {
    status: 307,
    headers: {
      Location: "/preview/" + framePorts.get(from) + url.pathname + url.search,
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
`;

/** sw.js: answers for the previewed pages. */
export const SERVICE_WORKER = [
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
    `  let m = clientUrl.match(/\\/preview\\/(\\d+)\\//);
  if (!m) {
    await loadFramePorts();
    if (framePorts.has(id)) m = [null, framePorts.get(id)];
  }
  if (!m) return passThrough(event, url);\n`,
  ],
];
