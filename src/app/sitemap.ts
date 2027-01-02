import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publicMaps, shelves, SITE } from "@/lib/seo";

/** Every public page: home, Explore, each topic and type shelf, About, the legal pages and every ready map. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // built on request (from an hour-long cache), never at build time
  const rows = await publicMaps();
  const fixed = [
    "",
    "/explore",
    "/about",
    "/legal/terms",
    "/legal/privacy",
    "/legal/guidelines",
    "/legal/copyright",
  ];
  return [
    ...fixed.map((p) => ({
      url: `${SITE}${p}`,
      changeFrequency: "weekly" as const,
      priority: p === "" ? 1 : 0.6,
    })),
    ...shelves().map((s) => ({
      url: `${SITE}/maps/${s.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...rows.map((m) => ({
      url: `${SITE}/m/${m.slug}`,
      lastModified: m.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.7,
      images: [`${SITE}/api/og/${m.slug}`],
    })),
  ];
}
