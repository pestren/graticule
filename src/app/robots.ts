import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

/** Search engines and AI crawlers may read the public pages; member-only and API pages are off limits. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/explore",
          "/maps/",
          "/m/",
          "/about",
          "/legal/",
          "/llms.txt",
          "/api/og/",
          "/api/media/",
        ],
        disallow: [
          "/api/",
          "/home",
          "/following",
          "/settings",
          "/admin",
          "/onboarding",
          "/agree",
          "/new",
          "/search",
          "/sign-in",
          "/join",
          "/u/",
          "/c/",
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
