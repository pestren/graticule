import { cacheLife } from "next/cache";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { maps } from "@/db/schema";
import { MAP_TYPE_BLURBS, MAP_TYPE_LABELS, type MapType } from "./map-types";
import { TOPICS, topicBlurb, topicLabel } from "./topics";

export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://graticule.pestren.com";
export const SITE_DESCRIPTION =
  "Graticule is a place to find, save and share maps of every kind: historic surveys and topo sheets, aerial and satellite views, state and professional maps, hand-drawn and 3D maps, with the source and licence of each.";

/** Every shelf a visitor can browse at /maps/<slug>: the topics, then the map types. */
export function shelves() {
  return [
    ...TOPICS.map((t) => ({ slug: t.slug as string, kind: "topic" as const, label: t.label })),
    ...(Object.keys(MAP_TYPE_LABELS) as MapType[]).map((t) => ({
      slug: t as string,
      kind: "type" as const,
      label: MAP_TYPE_LABELS[t],
    })),
  ];
}

export function shelf(slug: string) {
  const s = shelves().find((x) => x.slug === slug);
  if (!s) return null;
  return {
    ...s,
    heading: s.kind === "topic" ? `Maps of ${topicLabel(slug).toLowerCase()}` : `${s.label} maps`,
    blurb: s.kind === "topic" ? topicBlurb(slug) : MAP_TYPE_BLURBS[slug as MapType],
  };
}

/** Ready maps for the sitemap and llms.txt, newest first. Cached for an hour. */
export async function publicMaps(limit = 5000) {
  "use cache";
  cacheLife("hours");
  return getDb()
    .select({
      slug: maps.slug,
      title: maps.title,
      type: maps.type,
      updatedAt: maps.updatedAt,
      year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
    })
    .from(maps)
    .where(and(eq(maps.status, "ready"), isNull(maps.deletedAt)))
    .orderBy(desc(maps.createdAt))
    .limit(limit);
}
