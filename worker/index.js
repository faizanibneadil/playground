// Cloudflare Worker for code.devslix.com. Everything is the static export
// (env.ASSETS) except two same-origin proxies for the Wasmer SDK used by
// /templates/<slug>/ (see scripts/prepare-runtimes.mjs): the browser can't
// always reach registry.wasmer.io / cdn.wasmer.io directly, and a same-origin
// response also needs no CORS or Cross-Origin-Resource-Policy headers on the
// cross-origin isolated page. Only the two routes the SDK uses are proxied.

const REGISTRY = "https://registry.wasmer.io/graphql";
const CDN = "https://cdn.wasmer.io/";

/** @param {Response} upstream */
function relay(upstream, extraHeaders = {}) {
  const headers = new Headers(upstream.headers);
  headers.delete("set-cookie");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  return new Response(upstream.body, { status: upstream.status, headers });
}

/** Clean 502 when the upstream can't be reached (instead of a Worker exception). */
function badGateway(error) {
  console.error("wasmer proxy upstream failed:", error);
  return new Response("Bad Gateway: the Wasmer server could not be reached.", {
    status: 502,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (request: Request) => Promise<Response> } }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/wasmer-registry/graphql") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "POST" },
        });
      }
      let upstream;
      try {
        upstream = await fetch(REGISTRY, {
          method: "POST",
          headers: {
            "content-type": request.headers.get("content-type") ?? "application/json",
            accept: request.headers.get("accept") ?? "*/*",
          },
          body: request.body,
        });
      } catch (error) {
        return badGateway(error);
      }
      return relay(upstream, { "Cache-Control": "no-store" });
    }

    // Package images are content-addressed (sha256 file names): cache hard.
    const webc = url.pathname.match(/^\/wasmer-cdn\/(webcimages\/[0-9a-f]{64}\.webc)$/);
    if (webc) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      }
      let upstream;
      try {
        upstream = await fetch(CDN + webc[1], {
          method: request.method,
          headers: { accept: request.headers.get("accept") ?? "*/*" },
          cf: { cacheEverything: true, cacheTtl: 31_536_000 },
        });
      } catch (error) {
        return badGateway(error);
      }
      // Served as application/wasm, a type Cloudflare compresses on the way
      // out (gzip/brotli; Edge.js shrinks from ~78 MB to ~25 MB). The browser
      // decodes it before the SDK sees the bytes; the SDK doesn't check the
      // type. (Compression drops Content-Length, so the page shows MB, not %.)
      return relay(
        upstream,
        upstream.ok
          ? {
              "Content-Type": "application/wasm",
              "Cache-Control": "public, max-age=31536000, immutable",
            }
          : {},
      );
    }

    return env.ASSETS.fetch(request);
  },
};
