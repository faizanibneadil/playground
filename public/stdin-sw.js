/*
 * stdin relay for interactive programs (Python's input()).
 *
 * A Web Worker can't wait for the user asynchronously in the middle of a
 * synchronous call like input(), but it can make a *synchronous* XHR. The
 * Python worker requests /__stdin__/?key=…, this service worker holds that
 * request open until the page posts the line the user typed, then answers
 * with it. Nothing else is intercepted.
 */
const waiting = new Map(); // key -> respond(message)
const ready = new Map(); // key -> message that arrived before the request
const HOLD_MS = 4 * 60 * 1000; // re-polled by the worker, keeps events short

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

function toResponse(m) {
  if (m.eof) return new Response(null, { status: 204 });
  return new Response(m.value, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/__stdin__/") return;
  const key = url.searchParams.get("key") || "";
  e.respondWith(
    new Promise((resolve) => {
      if (ready.has(key)) {
        resolve(toResponse(ready.get(key)));
        ready.delete(key);
        return;
      }
      // Answer "not yet" before the browser would cut a long-running event;
      // the worker simply asks again.
      const timer = setTimeout(() => {
        waiting.delete(key);
        resolve(new Response(null, { status: 202 }));
      }, HOLD_MS);
      waiting.set(key, (m) => {
        clearTimeout(timer);
        resolve(toResponse(m));
      });
    }),
  );
});

self.addEventListener("message", (e) => {
  const m = e.data;
  if (m?.type !== "stdin" || typeof m.key !== "string") return;
  const respond = waiting.get(m.key);
  if (respond) {
    waiting.delete(m.key);
    respond(m);
  } else {
    ready.set(m.key, m);
  }
});
