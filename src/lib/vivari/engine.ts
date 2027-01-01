import type { Vivari } from "@vivari/core";
import { VM_COMMANDS } from "@/lib/vivari-commands";

/** A worker left by an older version of this site may still control the page and
 * would answer for the preview: wait until Vivari's own has replaced it. */
async function replaceOldServiceWorker() {
  const sw = navigator.serviceWorker;
  if (!sw?.controller || sw.controller.scriptURL.endsWith("/sw.js")) return;
  const replaced = new Promise((resolve) =>
    sw.addEventListener("controllerchange", resolve, { once: true }),
  );
  await sw.register("/sw.js");
  await replaced;
}

async function start(): Promise<Vivari> {
  // Inside the VM "localhost" is the VM itself, so Python could not fetch its own
  // files from there. Development only: the site has a real host name.
  if (location.hostname === "localhost") {
    location.hostname = "app.localhost";
    return new Promise(() => {});
  }
  if (crossOriginIsolated) await replaceOldServiceWorker();
  // Served as it is by prepare-vivari.mjs: it finds its workers by absolute URL.
  const url = "/vendor/vivari/index.js";
  const sdk: typeof import("@vivari/core") = await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ url
  );
  return sdk.Vivari.boot({
    localhostSubdomains: "host",
    commands: VM_COMMANDS,
    // Puts public/vv-devtools/chobitsu.js, our console relay, into previewed pages.
    devtools: true,
  });
}

let booting: Promise<Vivari> | null = null;

/** The one Vivari instance of this page. A failed start can be tried again. */
export function boot(): Promise<Vivari> {
  booting ??= start().catch((err) => {
    booting = null;
    throw err;
  });
  return booting;
}

export function bootErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code;
  if (code === "ERR_NOT_ISOLATED")
    return "This page can't run code here: the browser did not isolate it. Reload the page, open it in its own tab, or update your browser.";
  return `The code runner could not start. Check your connection and press Run to try again. (${err instanceof Error ? err.message : String(err)})`;
}
