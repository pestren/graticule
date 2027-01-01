import { and, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { collections, maps, saves, searchCounts, searchPeople, users } from "@/db/schema";
import type { GridMap } from "@/components/site/MapGrid";
import { MAP_TYPE_BLURBS, MAP_TYPE_LABELS, type MapType } from "./map-types";
import { isShowable } from "./blocklist";
import { mediaUrl } from "./media";
import { TOPICS, topicBlurb, topicLabel, type Topic } from "./topics";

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

/** Ready, not deleted maps, newest first; optional type or topic filter; one page after `cursor`. */
export async function exploreMaps(
  db: DB,
  opts: { type?: MapType; topic?: Topic; cursor?: string | null; limit?: number },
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
        opts.topic ? sql`${maps.topics} @> array[${opts.topic}]::text[]` : undefined,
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
      handle: r.handle ?? undefined,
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

/** A term trends only when this many different people searched it in the last 24 hours. */
export const TRENDING_MIN_PEOPLE = 3;

/** True when a search term finds at least one ready map (same match rule as /search). */
const findsMap = (term: ReturnType<typeof sql>) => sql`exists (
  select 1 from ${maps}
  where ${maps.status} = 'ready' and ${maps.deletedAt} is null
    and (${maps.searchDoc} @@ websearch_to_tsquery('english', ${term})
         or word_similarity(${term}, ${maps.title}) >= 0.45))`;

/**
 * Trending searches: terms searched by at least 3 different people in the last 24 hours that find
 * at least one map and pass the word filter, most people first. Topped up with starter searches
 * that also find a map, so nothing shown leads to an empty page.
 */
export async function trendingSearches(db: DB, limit = 12): Promise<string[]> {
  const rows = await db
    .select({ term: searchPeople.term })
    .from(searchPeople)
    .where(gte(searchPeople.hour, sql`now() - interval '24 hours'`))
    .groupBy(searchPeople.term)
    // the match check runs once per term, after grouping, not once per search
    .having(
      and(
        sql`count(distinct ${searchPeople.userId}) >= ${TRENDING_MIN_PEOPLE}`,
        findsMap(sql`${searchPeople.term}`),
      ),
    )
    .orderBy(desc(sql`count(distinct ${searchPeople.userId})`), searchPeople.term)
    .limit(limit * 2);
  const terms = rows
    .map((r) => r.term)
    .filter(isShowable)
    .slice(0, limit);
  if (terms.length < limit) {
    const list = sql.join(
      STARTER_SEARCHES.map((x) => sql`${x}`),
      sql`, `,
    );
    const starters = (await db.execute(sql`
      select t from unnest(array[${list}]::text[]) with ordinality as s(t, i)
      where ${findsMap(sql`s.t`)} order by i`)) as unknown as { rows: { t: string }[] };
    for (const { t } of starters.rows)
      if (terms.length < limit && !terms.some((x) => x.toLowerCase() === t.toLowerCase()))
        terms.push(t);
  }
  return terms;
}

/** Normalises a search for counting: trimmed, lower case, spaces collapsed, at most 60 chars. */
export const normaliseTerm = (q: string) =>
  q.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);

/**
 * Adds one to this hour's count for a search and notes who searched it (TODO E7), so trending can
 * count people rather than searches. Empty or 1-letter searches aren't counted.
 */
export async function countSearch(db: DB, q: string, userId?: string): Promise<void> {
  const term = normaliseTerm(q);
  if (term.length < 2) return;
  if (userId)
    await db
      .insert(searchPeople)
      .values({ term, hour: sql`date_trunc('hour', now())`, userId })
      .onConflictDoNothing();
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
      handle: r.handle ?? undefined,
      year: r.year ?? undefined,
    })),
    more: rows.length > PAGE_SIZE,
  };
}

/** A 96 px copy through Next's image optimiser: the strips show 36–48 px squares. */
const thumb = (src: string, w = 96) =>
  src ? `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75` : "";

export type TopicShelf = {
  kind: "topic" | "type";
  slug: string;
  label: string;
  /** One line shown when the row is opened. */
  blurb: string;
  href: string;
  count: number;
  /** imageUrl is the 96 px thumbnail; cardUrl a 384 px copy for the opened row. */
  maps: { slug: string; title: string; imageUrl: string; cardUrl: string }[];
};

/** Thumbnails per topic row on Explore (the storyboard asked for 5–10). */
export const SHELF_MAPS = 8;
/** How many "top" rows, then how many extra rows picked at random below them. */
export const TOP_SHELVES = 10;
export const MORE_SHELVES = 10;

/**
 * The big-word topic list on Explore: every topic tag and map type that has maps, as one list.
 * Top rows: most active in the last 7 days (new maps + saves), then most maps. Below them, up to 10
 * others at random so smaller topics get seen too. Each row carries its newest maps.
 */
export async function topicShelves(
  db: DB,
  opts: { random?: () => number } = {},
): Promise<{ top: TopicShelf[]; more: TopicShelf[] }> {
  const res = (await db.execute(sql`
    with live as (
      select id, slug, title, type, topics, media_key, ai_label, created_at from ${maps}
      where status = 'ready' and deleted_at is null
    ),
    tagged as (
      select 'topic' as kind, t as slug, l.id, l.slug as map_slug, l.title, l.media_key, l.ai_label, l.created_at
        from live l cross join unnest(l.topics) as t
      union all
      select 'type', l.type, l.id, l.slug, l.title, l.media_key, l.ai_label, l.created_at from live l
    ),
    recent_saves as (
      select map_id, count(*)::int as n from ${saves}
      where created_at > now() - interval '7 days' group by map_id
    ),
    scored as (
      select kind, slug, count(*)::int as count,
        (count(*) filter (where created_at > now() - interval '7 days')
          + coalesce(sum(rs.n), 0))::int as recent
      from tagged left join recent_saves rs on rs.map_id = tagged.id
      group by kind, slug
    ),
    ranked as (
      select kind, slug, map_slug, title, media_key,
        row_number() over (partition by kind, slug order by created_at desc, id desc) as r
      from tagged
      -- AI-assisted maps are blurred or hidden elsewhere; tiny thumbs can't do that, so skip them
      where ai_label = 'none'
    )
    select s.kind, s.slug, s.count, s.recent,
      coalesce(json_agg(json_build_object('slug', r.map_slug, 'title', r.title, 'key', r.media_key)
        order by r.r) filter (where r.r is not null), '[]') as maps
    from scored s
    left join ranked r on r.kind = s.kind and r.slug = s.slug and r.r <= ${SHELF_MAPS}
    group by s.kind, s.slug, s.count, s.recent
  `)) as unknown as {
    rows: {
      kind: "topic" | "type";
      slug: string;
      count: number;
      recent: number;
      maps: { slug: string; title: string; key: string | null }[] | string;
    }[];
  };
  const known = new Set<string>(TOPICS.map((t) => t.slug));
  const shelves = res.rows
    .filter((r) => (r.kind === "type" ? r.slug in MAP_TYPE_LABELS : known.has(r.slug)))
    .map((r) => {
      const list = typeof r.maps === "string" ? JSON.parse(r.maps) : r.maps;
      return {
        kind: r.kind,
        slug: r.slug,
        label: r.kind === "type" ? MAP_TYPE_LABELS[r.slug as MapType] : topicLabel(r.slug),
        blurb: r.kind === "type" ? MAP_TYPE_BLURBS[r.slug as MapType] : topicBlurb(r.slug),
        href: r.kind === "type" ? `/explore?type=${r.slug}` : `/explore?topic=${r.slug}`,
        count: Number(r.count),
        recent: Number(r.recent),
        maps: (list as { slug: string; title: string; key: string | null }[]).map((m) => ({
          slug: m.slug,
          title: m.title,
          imageUrl: thumb(mediaUrl(m.key)),
          cardUrl: thumb(mediaUrl(m.key), 384),
        })),
      };
    })
    .sort((a, b) => b.recent - a.recent || b.count - a.count || a.label.localeCompare(b.label));
  const top = shelves.slice(0, TOP_SHELVES);
  const rest = shelves.slice(TOP_SHELVES);
  const rnd = opts.random ?? Math.random;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const strip = ({ recent: _r, ...s }: TopicShelf & { recent: number }) => s;
  return { top: top.map(strip), more: rest.slice(0, MORE_SHELVES).map(strip) };
}
