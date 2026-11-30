/**
 * Page side of the stdin relay (see public/stdin-sw.js): makes sure the
 * service worker controls this page — so workers started from it are
 * controlled too — and forwards the lines the user types.
 */

let bridge: Promise<boolean> | null = null;

/** Resolves true once input() can be answered interactively. */
export function ensureStdinBridge(): Promise<boolean> {
  bridge ??= (async () => {
    if (!("serviceWorker" in navigator)) return false;
    try {
      const sw = navigator.serviceWorker;
      await sw.register("/stdin-sw.js", { scope: "/" });
      await sw.ready;
      if (!sw.controller) {
        // First visit: wait for clients.claim() to take this page over.
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 4000);
          sw.addEventListener(
            "controllerchange",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
      }
      return Boolean(sw.controller);
    } catch {
      return false;
    }
  })();
  return bridge;
}

/** Sends one line (or EOF with null) to the program waiting on `key`. */
export async function sendStdin(key: string, value: string | null) {
  const sw = navigator.serviceWorker;
  const target = sw.controller ?? (await sw.ready).active;
  target?.postMessage({ type: "stdin", key, value: value ?? "", eof: value === null });
}
