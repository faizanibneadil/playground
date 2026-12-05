import type { NextConfig } from "next";

/**
 * The template playgrounds (/templates/<slug>/) run Wasmer, whose workers
 * share memory through SharedArrayBuffer — only available on a
 * cross-origin-isolated page. In production the static host sets these
 * headers from public/_headers; `headers()` covers `next dev` (a static
 * export ignores it).
 */
const CROSS_ORIGIN_ISOLATION = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  // Enables the React Compiler (babel-plugin-react-compiler) so components
  // are auto-memoized by the compiler instead of by hand. We deliberately
  // avoid manual useMemo/useCallback/React.memo in this codebase and let
  // the compiler do that optimization work instead.
  reactCompiler: true,
  ...(process.env.NODE_ENV === "development" && {
    async headers() {
      return [
        { source: "/templates/:path*", headers: CROSS_ORIGIN_ISOLATION },
        {
          source: "/runtimes/wasmer/:path*",
          headers: [
            CROSS_ORIGIN_ISOLATION[1],
            { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          ],
        },
      ];
    },
    // The Wasmer registry proxy that worker/index.js serves in production.
    // (trailingSlash first redirects /wasmer-registry/graphql — a 308, so the
    // POST survives — and the registry itself has no trailing slash.)
    async rewrites() {
      return [
        {
          source: "/wasmer-registry/graphql/",
          destination: "https://registry.wasmer.io/graphql",
        },
        { source: "/wasmer-cdn/:path*", destination: "https://cdn.wasmer.io/:path*" },
      ];
    },
  }),
};

export default nextConfig;
