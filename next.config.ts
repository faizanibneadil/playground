import type { NextConfig } from "next";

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
  // Vivari needs a cross-origin isolated page. The built site gets the same
  // headers from public/_headers; an export can't set them, so development only.
  ...(process.env.NODE_ENV === "development" && {
    headers: async () => [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ],
  }),
};

export default nextConfig;
