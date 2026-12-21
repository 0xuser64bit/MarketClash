import type { NextConfig } from "next";

// Validate environment variables at build and dev-server start, not at first use.
import "./src/env";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The collection moved into the profile; keep old links working.
  redirects: async () => [
    { source: "/collection", destination: "/profile", permanent: true },
  ],
  partialPrefetching: true,
  turbopack: {
    // @anchor-lang/core's browser build still requires `fs` inside NodeWallet, which the
    // app never uses (wallets sign through the adapter). Give the browser an empty module.
    resolveAlias: {
      fs: { browser: "./src/lib/shims/empty.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
