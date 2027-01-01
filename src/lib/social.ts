/**
 * Follows, the Following feed, notifications, For You, and reports (screens 09 and 10).
 */
import { and, desc, eq, inArray, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  activity,
  collections,
  follows,
  maps,
  notifications,
  reports,
  saves,
  users,
} from "@/db/schema";
import { decodeCursor, encodeCursor } from "./explore";
import { newId } from "./ids";
import { mapsByIds, toGrid, UserError } from "./maps";
import type { MapType } from "./map-types";
import { mediaUrl } from "./media";

/* ---------- Follows ---------- */

export async function follow(db: DB, followerId: string, followeeId: string) {
  if (followerId === followeeId) throw new UserError("You can't follow yourself.");
  const ins = await db
    .insert(follows)
    .values({ followerId, followeeId })
    .onConflictDoNothing()
    .returning({ f: follows.followerId });
  if (ins.length === 0) return;
  const [back] = await db
    .select({ f: follows.followerId })
    .from(follows)
    .where(and(eq(follows.followerId, followeeId), eq(follows.followeeId, followerId)))
    .limit(1);
  await db.insert(notifications).values({
    id: newId(),
    userId: followeeId,
    kind: back ? "followed_back" : "followed",
    actorId: followerId,
  });
}

export async function unfollow(db: DB, followerId: string, followeeId: string) {
  await db
    .delete(follows)
    .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)));
}

export async function followingIds(db: DB, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: follows.followeeId })
    .from(follows)
    .where(eq(follows.followerId, userId));
  return rows.map((r) => r.id);
}

/** People to follow: who posted or curated most lately, minus me and whom I follow. */
export async function suggestedPeople(db: DB, userId: string, limit = 5) {
  const mine = await followingIds(db, userId);
  const rows = await db
    .select({
      id: users.id,
      handle: users.handle,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      maps: sql<number>`(select count(*) from maps m where m.owner_id = ${users.id} and m.status = 'ready' and m.deleted_at is null)::int`,
    })
    .from(users)
    .where(
      and(
        ne(users.id, userId),
        eq(users.status, "active"),
        sql`${users.handle} is not null`,
        mine.length ? notInArray(users.id, mine) : undefined,
      ),
    )
    .orderBy(
      desc(
        sql`(select count(*) from maps m where m.owner_id = ${users.id} and m.status = 'ready')`,
      ),
      desc(users.karma),
    )
    .limit(limit);
  return rows.map((r) => ({
    ...r,
    why: r.maps > 0 ? `${r.maps} map${r.maps === 1 ? "" : "s"} posted` : "New on Graticule",
  }));
}

/* ---------- Following feed ---------- */

export type ActivityCard = {
  id: string;
  handle: string;
  avatarUrl: string | null;
  verb: string;
  at: Date;
  what: string;
  where: string | null;
  whereHref: string | null;
  maps: ReturnType<typeof toGrid>[];
};

/** Activity from people I follow, newest first, keyset paged. */
export async function followingFeed(
  db: DB,
  userId: string,
  cursor?: string | null,
  limit = 20,
): Promise<{ items: ActivityCard[]; next: string | null }> {
  const ids = await followingIds(db, userId);
  if (ids.length === 0) return { items: [], next: null };
  const after = decodeCursor(cursor);
  const rows = await db
    .select({
      id: activity.id,
      verb: activity.verb,
      at: activity.createdAt,
      mapId: activity.mapId,
      handle: users.handle,
      avatarUrl: users.avatarUrl,
      colName: collections.name,
      colSlug: collections.slug,
      colVis: collections.visibility,
    })
    .from(activity)
    .innerJoin(users, eq(users.id, activity.actorId))
    .leftJoin(collections, eq(collections.id, activity.collectionId))
    .where(
      and(
        inArray(activity.actorId, ids),
        or(isNull(activity.collectionId), eq(collections.visibility, "public")),
        after
          ? or(
              lt(activity.createdAt, after.at),
              and(eq(activity.createdAt, after.at), lt(activity.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(activity.createdAt), desc(activity.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const gridMaps = await mapsByIds(
    db,
    page.map((r) => r.mapId).filter((x): x is string => !!x),
  );
  const bySlugId = new Map(gridMaps.map((g) => [g.id, g]));
  const items: ActivityCard[] = [];
  for (const r of page) {
    const m = r.mapId ? bySlugId.get(r.mapId) : undefined;
    if (r.mapId && !m) continue; // map deleted or hidden since
    const what =
      r.verb === "posted"
        ? "posted 1 map"
        : r.verb === "saved"
          ? "saved 1 map"
          : "started a collection";
    items.push({
      id: r.id,
      handle: r.handle ?? "someone",
      avatarUrl: r.avatarUrl,
      verb: r.verb,
      at: r.at,
      what,
      where: r.colName ? (r.verb === "saved" ? `to ${r.colName}` : r.colName) : null,
      whereHref: r.colSlug ? `/c/${r.colSlug}` : null,
      maps: m ? [m] : [],
    });
  }
  const last = page.at(-1);
  return {
    items,
    next: rows.length > limit && last ? encodeCursor(last.at, last.id) : null,
  };
}

/* ---------- Notifications (lightning panel) ---------- */

export async function listNotifications(db: DB, userId: string, limit = 20) {
  return db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      at: notifications.createdAt,
      readAt: notifications.readAt,
      actorId: notifications.actorId,
      handle: users.handle,
      avatarUrl: users.avatarUrl,
      mapSlug: maps.slug,
      mapTitle: maps.title,
      iFollow: sql<boolean>`exists(select 1 from follows f where f.follower_id = ${userId} and f.followee_id = ${notifications.actorId})`,
    })
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .leftJoin(maps, eq(maps.id, notifications.mapId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function unreadCount(db: DB, userId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return Number(n);
}

export async function markAllRead(db: DB, userId: string) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

/* ---------- For You ---------- */

/**
 * For You: maps of the picked types first (newest), then popular this week, never my own,
 * never ones I already saved. Keyset is by position, so the list is built once per request.
 */
export async function forYou(db: DB, user: { id: string; interests: string[] }, limit = 60) {
  const picked = user.interests as MapType[];
  const notSaved = sql`not exists(select 1 from saves s where s.map_id = ${maps.id} and s.user_id = ${user.id})`;
  const base = and(
    eq(maps.status, "ready"),
    isNull(maps.deletedAt),
    ne(maps.ownerId, user.id),
    notSaved,
  );
  const cols = {
    id: maps.id,
    slug: maps.slug,
    title: maps.title,
    type: maps.type,
    mediaKey: maps.mediaKey,
    width: maps.width,
    height: maps.height,
    aiLabel: maps.aiLabel,
    year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
    handle: users.handle,
  };
  const first = picked.length
    ? await db
        .select(cols)
        .from(maps)
        .innerJoin(users, eq(users.id, maps.ownerId))
        .where(and(base, inArray(maps.type, picked)))
        .orderBy(desc(maps.createdAt))
        .limit(limit)
    : [];
  const seen = new Set(first.map((r) => r.id));
  const popular = await db
    .select(cols)
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(base)
    .orderBy(
      desc(
        sql`(select count(*) from saves s where s.map_id = ${maps.id} and s.created_at > now() - interval '7 days')`,
      ),
      desc(maps.saveCount),
      desc(maps.createdAt),
    )
    .limit(limit);
  // Interleave: 2 picked, 1 popular, so the feed doesn't feel like one type only.
  const out: typeof first = [];
  const pop = popular.filter((r) => !seen.has(r.id));
  let i = 0,
    j = 0;
  while (out.length < limit && (i < first.length || j < pop.length)) {
    if (i < first.length) out.push(first[i++]);
    if (i < first.length && out.length < limit) out.push(first[i++]);
    if (j < pop.length && out.length < limit) out.push(pop[j++]);
  }
  return out.map((r) => ({ ...toGrid(r), id: r.id }));
}

export async function savesCount(db: DB, userId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: sql<number>`count(distinct ${saves.mapId})::int` })
    .from(saves)
    .where(eq(saves.userId, userId));
  return Number(n);
}

/* ---------- Reports (G8) ---------- */

export const REPORT_REASONS = [
  { id: "copyright", t: "Copyright", d: "It's someone else's work, posted without permission" },
  { id: "source", t: "Missing or wrong source", d: "The link, maker or licence is wrong" },
  { id: "ai", t: "AI-made, not labelled", d: "Made or helped by AI, without the AI label" },
  { id: "fake", t: "Fake or misleading", d: "A made-up map shown as real" },
  { id: "privacy", t: "Shows private information", d: "Someone's home, address or personal data" },
  { id: "sensitive", t: "Sensitive site", d: "Shows a site that could put people at risk" },
  { id: "spam", t: "Spam", d: "Ads, scams or the same map again and again" },
  { id: "hate", t: "Hate or harassment", d: "Attacks a person or a group" },
  { id: "adult", t: "Nudity or graphic violence", d: "Not allowed anywhere on Graticule" },
  { id: "other", t: "Something else", d: "Tell us in a few words" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

/** One report per person per thing; duplicates return `duplicate`. */
export async function fileReport(
  db: DB,
  reporterId: string,
  target: { type: "map" | "comment" | "user" | "collection"; id: string },
  reason: string,
  note?: string,
): Promise<"created" | "duplicate"> {
  if (!REPORT_REASONS.some((r) => r.id === reason)) throw new UserError("Pick a reason.");
  const ins = await db
    .insert(reports)
    .values({
      id: newId(),
      reporterId,
      targetType: target.type,
      targetId: target.id,
      reason,
      note: note?.trim().slice(0, 500) || null,
    })
    .onConflictDoNothing()
    .returning({ id: reports.id });
  return ins.length ? "created" : "duplicate";
}

/** Maps reported by this person are hidden from their feeds. */
export async function reportedMapIds(db: DB, userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ id: reports.targetId })
    .from(reports)
    .where(and(eq(reports.reporterId, userId), eq(reports.targetType, "map")));
  return new Set(rows.map((r) => r.id));
}

export { mediaUrl };

/* ---------- Profile page ---------- */

export async function profileByHandle(db: DB, handle: string, viewerId: string) {
  const [u] = await db
    .select()
    .from(users)
    .where(and(sql`${users.handle} = ${handle}`, eq(users.status, "active")))
    .limit(1);
  if (!u) return null;
  const [[{ followers }], [{ following }], [{ iFollow }]] = await Promise.all([
    db
      .select({ followers: sql<number>`count(*)::int` })
      .from(follows)
      .where(eq(follows.followeeId, u.id)),
    db
      .select({ following: sql<number>`count(*)::int` })
      .from(follows)
      .where(eq(follows.followerId, u.id)),
    db
      .select({ iFollow: sql<boolean>`count(*) > 0` })
      .from(follows)
      .where(and(eq(follows.followerId, viewerId), eq(follows.followeeId, u.id))),
  ]);
  const mine = u.id === viewerId;
  const posted = await db
    .select({
      id: maps.id,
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
    .where(and(eq(maps.ownerId, u.id), eq(maps.status, "ready"), isNull(maps.deletedAt)))
    .orderBy(desc(maps.createdAt))
    .limit(120);
  const cols = await db
    .select({
      id: collections.id,
      slug: collections.slug,
      name: collections.name,
      visibility: collections.visibility,
      itemCount: collections.itemCount,
      cover: sql<
        string | null
      >`(select m.media_key from saves s join maps m on m.id = s.map_id where s.collection_id = ${collections.id} and m.status = 'ready' and m.deleted_at is null order by s.created_at desc limit 1)`,
    })
    .from(collections)
    .where(
      and(eq(collections.ownerId, u.id), mine ? undefined : eq(collections.visibility, "public")),
    )
    .orderBy(desc(collections.isProfile), desc(collections.updatedAt));
  return {
    user: u,
    followers: Number(followers),
    following: Number(following),
    iFollow: !!iFollow,
    mine,
    maps: posted.map(toGrid),
    collections: cols.map((c) => ({ ...c, cover: c.cover ? mediaUrl(c.cover) : null })),
  };
}

/** Everything I saved, newest first (profile menu › All saved maps). */
export async function mySavedMaps(db: DB, userId: string) {
  const rows = await db
    .selectDistinctOn([maps.id], {
      id: maps.id,
      slug: maps.slug,
      title: maps.title,
      type: maps.type,
      mediaKey: maps.mediaKey,
      width: maps.width,
      height: maps.height,
      aiLabel: maps.aiLabel,
      year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
      handle: users.handle,
      at: saves.createdAt,
    })
    .from(saves)
    .innerJoin(maps, eq(maps.id, saves.mapId))
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(and(eq(saves.userId, userId), eq(maps.status, "ready"), isNull(maps.deletedAt)))
    .orderBy(maps.id, desc(saves.createdAt));
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime()).map(toGrid);
}
