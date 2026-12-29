import { and, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { collections, maps, saves, searchCounts, users } from "@/db/schema";
import type { GridMap } from "@/components/site/MapGrid";
import { MAP_TYPE_LABELS, type MapType } from "./map-types";
import { mediaUrl } from "./media";

export const PAGE_SIZE = 30;
/** Signed-out visitors see this many maps, then "Join to see more" (PRODUCT_RULES "Signed-out visitors"). */
export const GUEST_LIMIT = 20;

/** Keyset cursor: the last row's created_at and id, so new posts never shift or repeat a page. */
export const encodeCursor = (at: Date, id: string) =>
  Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");
export function decodeCursor(c: string | null | undefined): { at: Date; id: string } | null {
  if (!c) return null;
  const [iso, id] = Buffer.from(c, "base64url").toString().split("|");
  const at = new Date(iso ?? "");
  if (!id || Number.isNaN(at.getTime()) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { at, id };
}

export type ExploreMap = GridMap & { caption: string; year?: string };

/** Ready, not deleted maps, newest first; optional type filter; one page after `cursor`. */
export async function exploreMaps(
  db: DB,
  opts: { type?: MapType; cursor?: string | null; limit?: number },
): Promise<{ items: ExploreMap[]; next: string | null }> {
  const limit = Math.min(opts.limit ?? PAGE_SIZE, 60);
  const after = decodeCursor(opts.cursor);
  const rows = await db
    .select({
      id: maps.id,
      slug: maps.slug,
      title: maps.title,
      type: maps.type,
      mediaKey: maps.mediaKey,
      width: maps.width,
      height: maps.height,
      aiLabel: maps.aiLabel,
      createdAt: maps.createdAt,
      year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
      handle: users.handle,
    })
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(
      and(
        eq(maps.status, "ready"),
        isNull(maps.deletedAt),
        opts.type ? eq(maps.type, opts.type) : undefined,
        after
          ? or(
              lt(maps.createdAt, after.at),
              and(eq(maps.createdAt, after.at), lt(maps.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(maps.createdAt), desc(maps.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      slug: r.slug,
      title: r.title,
      imageUrl: mediaUrl(r.mediaKey),
      width: r.width ?? 4,
      height: r.height ?? 3,
      aiAssisted: r.aiLabel === "assisted",
      caption: `${MAP_TYPE_LABELS[r.type as MapType] ?? r.type} · @${r.handle ?? "someone"}`,
      year: r.year ?? undefined,
    })),
    next: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

export type PickedCollection = {
  slug: string;
  name: string;
  by: string;
  count: number;
  covers: string[];
};

/** "Collections picked by Graticule": public, non-profile collections with at least 3 maps, most followed first. */
export async function pickedCollections(db: DB, limit = 4): Promise<PickedCollection[]> {
  const cols = await db
    .select({
      id: collections.id,
      slug: collections.slug,
      name: collections.name,
      count: collections.itemCount,
      handle: users.handle,
    })
    .from(collections)
    .innerJoin(users, eq(users.id, collections.ownerId))
    .where(
      and(
        eq(collections.visibility, "public"),
        eq(collections.isProfile, false),
        gte(collections.itemCount, 3),
      ),
    )
    .orderBy(
      desc(collections.followerCount),
      desc(collections.itemCount),
      desc(collections.createdAt),
    )
    .limit(limit);
  return Promise.all(
    cols.map(async (c) => {
      const covers = await db
        .select({ key: maps.mediaKey })
        .from(saves)
        .innerJoin(maps, eq(maps.id, saves.mapId))
        .where(and(eq(saves.collectionId, c.id), eq(maps.status, "ready"), isNull(maps.deletedAt)))
        .orderBy(desc(saves.createdAt))
        .limit(3);
      return {
        slug: c.slug,
        name: c.name,
        by: `@${c.handle ?? "someone"}`,
        count: c.count,
        covers: covers.map((k) => mediaUrl(k.key)),
      };
    }),
  );
}

/** Shown until real searches pile up (storyboard 02). */
export const STARTER_SEARCHES = [
  "Sanborn fire maps",
  "1960s Bay Area topo",
  "Soviet military city maps",
  "Hand-drawn trail maps",
  "Lidar hillshade",
  "Ocean floor relief",
  "Medieval portolan charts",
  "Farm field boundaries",
  "Bird migration routes",
  "Moon geology",
  "Subway diagrams",
  "Three.js globe",
];

/** Most searched terms in the last 24 hours, topped up with starter searches. */
export async function trendingSearches(db: DB, limit = 12): Promise<string[]> {
  const rows = await db
    .select({ term: searchCounts.term, n: sql<number>`sum(${searchCounts.n})::int` })
    .from(searchCounts)
    .where(gte(searchCounts.hour, sql`now() - interval '24 hours'`))
    .groupBy(searchCounts.term)
    .orderBy(desc(sql`sum(${searchCounts.n})`))
    .limit(limit);
  const terms = rows.map((r) => r.term);
  for (const s of STARTER_SEARCHES)
    if (terms.length < limit && !terms.some((t) => t.toLowerCase() === s.toLowerCase()))
      terms.push(s);
  return terms;
}

/** Normalises a search for counting: trimmed, lower case, spaces collapsed, at most 60 chars. */
export const normaliseTerm = (q: string) =>
  q.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);

/** Adds one to this hour's count for a search (TODO E7). Empty or 1-letter searches aren't counted. */
export async function countSearch(db: DB, q: string): Promise<void> {
  const term = normaliseTerm(q);
  if (term.length < 2) return;
  await db
    .insert(searchCounts)
    .values({ term, hour: sql`date_trunc('hour', now())` })
    .onConflictDoUpdate({
      target: [searchCounts.term, searchCounts.hour],
      set: { n: sql`${searchCounts.n} + 1` },
    });
}

/**
 * /search (TODO E8): full text on title/type/description/maker, plus trigram word similarity on
 * the title so typos ("Sanbron") still match. Best matches first; 30 a page by offset.
 */
export async function searchMaps(
  db: DB,
  opts: { q: string; type?: MapType; page?: number },
): Promise<{ items: ExploreMap[]; more: boolean }> {
  const q = opts.q.trim().slice(0, 100);
  if (q.length < 2) return { items: [], more: false };
  const page = Math.max(0, Math.min(opts.page ?? 0, 20));
  const tsq = sql`websearch_to_tsquery('english', ${q})`;
  const rank = sql<number>`ts_rank(${maps.searchDoc}, ${tsq}) + word_similarity(${q}, ${maps.title})`;
  const rows = await db
    .select({
      slug: maps.slug,
      title: maps.title,
      type: maps.type,
      mediaKey: maps.mediaKey,
      width: maps.width,
      height: maps.height,
      aiLabel: maps.aiLabel,
      year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
      handle: users.handle,
    })
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(
      and(
        eq(maps.status, "ready"),
        isNull(maps.deletedAt),
        opts.type ? eq(maps.type, opts.type) : undefined,
        sql`(${maps.searchDoc} @@ ${tsq} or word_similarity(${q}, ${maps.title}) >= 0.45)`,
      ),
    )
    .orderBy(desc(rank), desc(maps.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return {
    items: rows.slice(0, PAGE_SIZE).map((r) => ({
      slug: r.slug,
      title: r.title,
      imageUrl: mediaUrl(r.mediaKey),
      width: r.width ?? 4,
      height: r.height ?? 3,
      aiAssisted: r.aiLabel === "assisted",
      caption: `${MAP_TYPE_LABELS[r.type as MapType] ?? r.type} · @${r.handle ?? "someone"}`,
      year: r.year ?? undefined,
    })),
    more: rows.length > PAGE_SIZE,
  };
}
