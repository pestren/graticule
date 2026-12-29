import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // legal pages read docs/legal at render time
  outputFileTracingIncludes: { "/legal/[doc]": ["./docs/legal/**"] },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
