import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // legal pages read docs/legal at render time
  outputFileTracingIncludes: { "/legal/[doc]": ["./docs/legal/**"] },
  // Security headers (SECURITY §5). Script nonces need every page rendered per request, which
  // would undo static rendering; until then scripts are limited to our origin and Clerk.
  async headers() {
    const clerk =
      "https://*.clerk.accounts.dev https://clerk.graticule.pestren.com https://challenges.cloudflare.com https://*.protect.clerk.com https://*.protect.clerk.com:*";
    const media = process.env.R2_PUBLIC_MEDIA_URL
      ? new URL(process.env.R2_PUBLIC_MEDIA_URL).origin
      : "";
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${clerk}${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: https://img.clerk.com https://*.googleusercontent.com ${media}`.trim(),
      "font-src 'self' data:",
      `connect-src 'self' ${clerk} https://*.r2.cloudflarestorage.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io`,
      `frame-src ${clerk}`,
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  cacheComponents: true,
  // Pages seen in the last 30 seconds open straight from the browser's cache when you switch
  // back (For You ⇄ Following ⇄ Explore). Likes, saves and posts refresh the page they change.
  experimental: { staleTimes: { dynamic: 30 } },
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
