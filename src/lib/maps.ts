/**
 * One map and what people do with it (screen 03): read, like, save to a collection, comment,
 * similar maps, delete. Counters on `maps` are kept in step in the same transaction.
 */
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  activity,
  collections,
  comments,
  likes,
  maps,
  mapSources,
  notifications,
  saves,
  users,
} from "@/db/schema";
import type { GridMap } from "@/components/site/MapGrid";
import { newId } from "./ids";
import { MAP_TYPE_LABELS, type MapType } from "./map-types";
import { mediaUrl } from "./media";
import { slugify } from "./slug";

export const LICENSE_LABELS: Record<string, string> = {
  public_domain: "Public domain",
  cc_by: "CC BY",
  cc_by_nc: "CC BY-NC",
  all_rights: "All rights reserved",
  unknown: "Licence unknown",
};

export type Viewer = { id: string; role: string } | null;
const isMod = (v: Viewer) => !!v && (v.role === "moderator" || v.role === "admin");

/** The map with its source and poster. Others see only `ready`; the owner and moderators see any status. */
export async function getMap(db: DB, slug: string, viewer: Viewer) {
  const [row] = await db
    .select({
      map: maps,
      source: mapSources,
      owner: {
        id: users.id,
        handle: users.handle,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        karma: users.karma,
        level: users.level,
        showLevel: users.showLevel,
      },
    })
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .leftJoin(mapSources, eq(mapSources.mapId, maps.id))
    .where(and(eq(maps.slug, slug), isNull(maps.deletedAt)))
    .limit(1);
  if (!row) return null;
  const mine = viewer?.id === row.map.ownerId;
  if (row.map.status !== "ready" && !mine && !isMod(viewer)) return null;
  return { ...row, mine };
}
export type MapRow = NonNullable<Awaited<ReturnType<typeof getMap>>>;

/** "Saved by": people who saved it into public collections, and a few of those collections. */
/**
 * Who saved a map: you (in any of your collections, private too), and how many others saved it
 * publicly. Other people's private saves are never counted or shown.
 */
export async function savedBy(db: DB, mapId: string, viewerId: string | null = null) {
  const [{ people, me }] = await db
    .select({
      people: sql<number>`count(distinct ${saves.userId}) filter (where ${collections.visibility} = 'public' and ${saves.userId} is distinct from ${viewerId}::uuid)::int`,
      me: sql<boolean>`coalesce(bool_or(${saves.userId} = ${viewerId}::uuid), false)`,
    })
    .from(saves)
    .innerJoin(collections, eq(collections.id, saves.collectionId))
    .where(eq(saves.mapId, mapId));
  const cols = await db
    .select({
      slug: collections.slug,
      name: collections.name,
      count: collections.itemCount,
      handle: users.handle,
    })
    .from(saves)
    .innerJoin(collections, eq(collections.id, saves.collectionId))
    .innerJoin(users, eq(users.id, collections.ownerId))
    .where(
      and(
        eq(saves.mapId, mapId),
        eq(collections.visibility, "public"),
        eq(collections.isProfile, false),
      ),
    )
    .orderBy(desc(collections.followerCount), desc(saves.createdAt))
    .limit(3);
  return { people: Number(people), me: Boolean(me), collections: cols };
}

/** The viewer's own collections (Profile first), with whether this map is in each. */
export async function myCollections(db: DB, userId: string, mapId?: string) {
  await ensureProfileCollection(db, userId);
  const rows = await db
    .select({
      id: collections.id,
      slug: collections.slug,
      name: collections.name,
      visibility: collections.visibility,
      isProfile: collections.isProfile,
      itemCount: collections.itemCount,
      has: mapId
        ? sql<boolean>`exists(select 1 from saves s where s.collection_id = ${collections.id} and s.map_id = ${mapId})`
        : sql<boolean>`false`,
    })
    .from(collections)
    .where(eq(collections.ownerId, userId))
    .orderBy(desc(collections.isProfile), desc(collections.updatedAt));
  return rows;
}

/** Everyone has a "Profile" collection; saves go there unless they pick another. */
export async function ensureProfileCollection(db: DB, userId: string): Promise<string> {
  const [found] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.ownerId, userId), eq(collections.isProfile, true)))
    .limit(1);
  if (found) return found.id;
  const id = newId();
  await db
    .insert(collections)
    .values({ id, slug: slugify("profile"), ownerId: userId, name: "Profile", isProfile: true })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.ownerId, userId), eq(collections.isProfile, true)))
    .limit(1);
  return row.id;
}

export class UserError extends Error {}

export async function createCollection(
  db: DB,
  userId: string,
  input: { name: string; description?: string; private?: boolean },
) {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 60) throw new UserError("Name must be 1 to 60 characters.");
  const id = newId();
  const slug = slugify(name);
  await db.insert(collections).values({
    id,
    slug,
    ownerId: userId,
    name,
    description: input.description?.trim().slice(0, 300) || null,
    visibility: input.private ? "private" : "public",
  });
  if (!input.private) {
    await db.insert(activity).values({
      id: newId(),
      actorId: userId,
      verb: "created_collection",
      collectionId: id,
    });
  }
  return { id, slug };
}

/** Save into one of my collections. Saving twice is a no-op. */
export async function saveMap(db: DB, userId: string, mapId: string, collectionId?: string) {
  const target = collectionId ?? (await ensureProfileCollection(db, userId));
  return db.transaction(async (tx) => {
    const [col] = await tx
      .select({ ownerId: collections.ownerId, visibility: collections.visibility })
      .from(collections)
      .where(eq(collections.id, target))
      .limit(1);
    if (!col || col.ownerId !== userId) throw new UserError("That collection isn't yours.");
    const [m] = await tx
      .select({ ownerId: maps.ownerId })
      .from(maps)
      .where(and(eq(maps.id, mapId), eq(maps.status, "ready"), isNull(maps.deletedAt)))
      .limit(1);
    if (!m) throw new UserError("This map isn't available.");
    const ins = await tx
      .insert(saves)
      .values({ collectionId: target, mapId, userId })
      .onConflictDoNothing()
      .returning({ mapId: saves.mapId });
    if (ins.length === 0) return { saved: false };
    await tx
      .update(collections)
      .set({ itemCount: sql`${collections.itemCount} + 1` })
      .where(eq(collections.id, target));
    await tx
      .update(maps)
      .set({ saveCount: sql`${maps.saveCount} + 1` })
      .where(eq(maps.id, mapId));
    // Saves into private collections stay private: no activity, no notification.
    if (col.visibility === "public") {
      await tx
        .insert(activity)
        .values({ id: newId(), actorId: userId, verb: "saved", mapId, collectionId: target });
      if (m.ownerId !== userId) {
        await tx.insert(notifications).values({
          id: newId(),
          userId: m.ownerId,
          kind: "saved_your_map",
          actorId: userId,
          mapId,
        });
      }
    }
    return { saved: true };
  });
}

export async function unsaveMap(db: DB, userId: string, mapId: string, collectionId: string) {
  return db.transaction(async (tx) => {
    const del = await tx
      .delete(saves)
      .where(
        and(eq(saves.collectionId, collectionId), eq(saves.mapId, mapId), eq(saves.userId, userId)),
      )
      .returning({ mapId: saves.mapId });
    if (del.length === 0) return;
    await tx
      .update(collections)
      .set({ itemCount: sql`greatest(${collections.itemCount} - 1, 0)` })
      .where(eq(collections.id, collectionId));
    await tx
      .update(maps)
      .set({ saveCount: sql`greatest(${maps.saveCount} - 1, 0)` })
      .where(eq(maps.id, mapId));
  });
}

/**
 * Like or unlike: `on` says which, so sending it twice changes nothing (one like per person per
 * map, kept by the table's key). The count is then recounted from the likes themselves, so quick
 * repeated clicks can't push it up or down by more than one.
 */
export async function setLike(
  db: DB,
  userId: string,
  mapId: string,
  on: boolean,
): Promise<{ liked: boolean; likeCount: number }> {
  return db.transaction(async (tx) => {
    if (on) {
      // only maps everyone can see: not hidden for review, removed or deleted
      const [m] = await tx
        .select({ id: maps.id })
        .from(maps)
        .where(and(eq(maps.id, mapId), eq(maps.status, "ready"), isNull(maps.deletedAt)));
      if (!m) throw new UserError("This map isn't available.");
      await tx.insert(likes).values({ userId, mapId }).onConflictDoNothing();
    } else await tx.delete(likes).where(and(eq(likes.userId, userId), eq(likes.mapId, mapId)));
    const [m] = await tx
      .update(maps)
      .set({ likeCount: sql`(select count(*)::int from ${likes} where ${likes.mapId} = ${mapId})` })
      .where(eq(maps.id, mapId))
      .returning({ likeCount: maps.likeCount });
    return { liked: on, likeCount: m?.likeCount ?? 0 };
  });
}

export const isLiked = async (db: DB, userId: string, mapId: string) =>
  (
    await db
      .select({ m: likes.mapId })
      .from(likes)
      .where(and(eq(likes.userId, userId), eq(likes.mapId, mapId)))
      .limit(1)
  ).length > 0;

/* ---------- Comments ---------- */

export const COMMENT_MAX = 1000;

export async function listComments(db: DB, mapId: string, limit = 50) {
  return (
    db
      .select({
        id: comments.id,
        body: comments.body,
        score: comments.score,
        createdAt: comments.createdAt,
        authorId: comments.authorId,
        handle: users.handle,
        avatarUrl: users.avatarUrl,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.authorId))
      .where(and(eq(comments.mapId, mapId), eq(comments.status, "visible")))
      // the newest ones, so a new comment always shows, then oldest-first to read like a thread
      .orderBy(desc(comments.createdAt))
      .limit(limit)
      .then((rows) => rows.reverse())
  );
}

export async function addComment(db: DB, userId: string, mapId: string, body: string) {
  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) throw new UserError("Write something first.");
  if (text.length > COMMENT_MAX)
    throw new UserError(`Comments are up to ${COMMENT_MAX} characters.`);
  return db.transaction(async (tx) => {
    const [m] = await tx
      .select({ id: maps.id })
      .from(maps)
      .where(and(eq(maps.id, mapId), eq(maps.status, "ready"), isNull(maps.deletedAt)))
      .limit(1);
    if (!m) throw new UserError("This map isn't available.");
    const id = newId();
    await tx.insert(comments).values({ id, mapId, authorId: userId, body: text });
    await tx
      .update(maps)
      .set({ commentCount: sql`${maps.commentCount} + 1` })
      .where(eq(maps.id, mapId));
    return id;
  });
}

export { linkify } from "./linkify";

/* ---------- Grids ---------- */

const gridCols = {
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
};
type GridRow = {
  slug: string;
  title: string;
  type: string;
  mediaKey: string | null;
  width: number | null;
  height: number | null;
  aiLabel: string;
  year: string | null;
  handle: string | null;
};
export const toGrid = (r: GridRow): GridMap & { caption: string } => ({
  slug: r.slug,
  title: r.title,
  imageUrl: mediaUrl(r.mediaKey),
  width: r.width ?? 4,
  height: r.height ?? 3,
  aiAssisted: r.aiLabel === "assisted",
  caption: `${MAP_TYPE_LABELS[r.type as MapType] ?? r.type} · @${r.handle ?? "someone"}`,
  handle: r.handle ?? undefined,
  year: r.year ?? undefined,
});

const readyMap = and(eq(maps.status, "ready"), isNull(maps.deletedAt));

/**
 * Similar maps. Uses the image embedding when both maps have one (pgvector, cosine);
 * until embeddings exist it falls back to the same type, then most-saved others.
 */
export async function similarMaps(db: DB, m: { id: string; type: string }, limit = 12) {
  const [{ hasEmb }] = await db
    .select({ hasEmb: sql<boolean>`${maps.embedding} is not null` })
    .from(maps)
    .where(eq(maps.id, m.id));
  const order = hasEmb
    ? [
        sql`${maps.embedding} <=> (select embedding from maps where id = ${m.id}) nulls last`,
        desc(maps.createdAt),
      ]
    : [sql`(${maps.type} = ${m.type}) desc`, desc(maps.saveCount), desc(maps.createdAt)];
  const rows = await db
    .select(gridCols)
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(and(readyMap, ne(maps.id, m.id)))
    .orderBy(...order)
    .limit(limit);
  return rows.map(toGrid);
}

/** The map's year and bounding box, for the page and its schema.org data (null when not set). */
export async function mapFacts(db: DB, mapId: string) {
  const [r] = await db
    .select({
      year: sql<string | null>`extract(year from lower(${maps.mapDate}))::int::text`,
      west: sql<number | null>`st_xmin(${maps.bbox}::geometry)`,
      south: sql<number | null>`st_ymin(${maps.bbox}::geometry)`,
      east: sql<number | null>`st_xmax(${maps.bbox}::geometry)`,
      north: sql<number | null>`st_ymax(${maps.bbox}::geometry)`,
    })
    .from(maps)
    .where(eq(maps.id, mapId));
  const place =
    r && r.west != null && r.south != null && r.east != null && r.north != null
      ? {
          west: Number(r.west),
          south: Number(r.south),
          east: Number(r.east),
          north: Number(r.north),
        }
      : null;
  return { year: r?.year ?? null, place };
}

/** Maps in a list of ids, in that order (feeds). */
export async function mapsByIds(db: DB, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select(gridCols)
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(and(readyMap, inArray(maps.id, ids)));
  const pos = new Map(ids.map((id, i) => [id, i]));
  return rows
    .sort((a, b) => pos.get(a.id)! - pos.get(b.id)!)
    .map((r) => ({ ...toGrid(r), id: r.id }));
}

/** A collection page. Private collections are visible only to their owner (F6). */
export async function getCollection(db: DB, slug: string, viewerId: string | null) {
  const [c] = await db
    .select({ col: collections, handle: users.handle, displayName: users.displayName })
    .from(collections)
    .innerJoin(users, eq(users.id, collections.ownerId))
    .where(eq(collections.slug, slug))
    .limit(1);
  if (!c) return null;
  if (c.col.visibility === "private" && c.col.ownerId !== viewerId) return null;
  const rows = await db
    .select(gridCols)
    .from(saves)
    .innerJoin(maps, eq(maps.id, saves.mapId))
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(and(eq(saves.collectionId, c.col.id), readyMap))
    .orderBy(desc(saves.createdAt))
    .limit(200);
  return { ...c, maps: rows.map(toGrid) };
}

/** Soft delete by the owner (or a moderator): gone from every collection and feed. */
export async function deleteMap(db: DB, viewer: NonNullable<Viewer>, mapId: string) {
  return db.transaction(async (tx) => {
    const [m] = await tx
      .select({ ownerId: maps.ownerId })
      .from(maps)
      .where(and(eq(maps.id, mapId), isNull(maps.deletedAt)))
      .limit(1);
    if (!m) throw new UserError("This map is already gone.");
    if (m.ownerId !== viewer.id && !isMod(viewer))
      throw new UserError("Only the poster can delete it.");
    const removed = await tx
      .delete(saves)
      .where(eq(saves.mapId, mapId))
      .returning({ c: saves.collectionId });
    for (const r of removed) {
      await tx
        .update(collections)
        .set({ itemCount: sql`greatest(${collections.itemCount} - 1, 0)` })
        .where(eq(collections.id, r.c));
    }
    await tx
      .update(maps)
      .set({ status: "deleted", deletedAt: new Date(), saveCount: 0 })
      .where(eq(maps.id, mapId));
  });
}
