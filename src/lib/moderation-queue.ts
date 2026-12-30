/**
 * Moderator queue (J5): open reports and maps held for review. Every action is logged in
 * mod_actions, and reporters hear the outcome.
 */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { activity, maps, modActions, notifications, reports, takedowns, users } from "@/db/schema";
import { newId } from "./ids";
import { deleteMap, UserError } from "./maps";
import { mediaUrl } from "./media";

export const isModerator = (u: { role: string }) => u.role === "moderator" || u.role === "admin";

export async function queue(db: DB) {
  const open = await db
    .select({
      targetType: reports.targetType,
      targetId: reports.targetId,
      n: sql<number>`count(*)::int`,
      reasons: sql<string[]>`array_agg(distinct ${reports.reason})`,
      notes: sql<string[]>`array_remove(array_agg(${reports.note}), null)`,
      first: sql<Date>`min(${reports.createdAt})`,
    })
    .from(reports)
    .where(eq(reports.status, "open"))
    .groupBy(reports.targetType, reports.targetId)
    .orderBy(desc(sql`count(*)`), sql`min(${reports.createdAt})`)
    .limit(100);
  const mapIds = [...open.filter((r) => r.targetType === "map").map((r) => r.targetId)];
  const held = await db
    .select({
      id: maps.id,
      slug: maps.slug,
      title: maps.title,
      mediaKey: maps.mediaKey,
      reason: maps.statusReason,
      handle: users.handle,
    })
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(and(eq(maps.status, "in_review"), isNull(maps.deletedAt)))
    .orderBy(maps.createdAt)
    .limit(100);
  const reported = mapIds.length
    ? await db
        .select({
          id: maps.id,
          slug: maps.slug,
          title: maps.title,
          mediaKey: maps.mediaKey,
          status: maps.status,
          handle: users.handle,
          email: users.email,
        })
        .from(maps)
        .innerJoin(users, eq(users.id, maps.ownerId))
        .where(inArray(maps.id, mapIds))
    : [];
  const byId = new Map(reported.map((m) => [m.id, { ...m, image: mediaUrl(m.mediaKey) }]));
  const notices = await db
    .select()
    .from(takedowns)
    .where(eq(takedowns.status, "open"))
    .orderBy(takedowns.createdAt)
    .limit(50);
  return {
    reports: open.map((r) => ({ ...r, map: byId.get(r.targetId) ?? null })),
    held: held.map((m) => ({ ...m, image: mediaUrl(m.mediaKey) })),
    takedowns: notices,
  };
}

/**
 * Maps a moderator removed in the last 30 days, with the poster's email and what they were
 * reported for, so the moderator can write to them (there's no email system in the app).
 */
export async function recentlyRemoved(db: DB) {
  const rows = await db
    .select({
      mapId: maps.id,
      slug: maps.slug,
      title: maps.title,
      handle: users.handle,
      email: users.email,
      at: modActions.createdAt,
      note: modActions.reason,
    })
    .from(modActions)
    .innerJoin(maps, eq(maps.id, modActions.targetId))
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(
      and(
        eq(modActions.action, "remove"),
        eq(modActions.targetType, "map"),
        sql`${modActions.createdAt} > now() - interval '30 days'`,
      ),
    )
    .orderBy(desc(modActions.createdAt))
    .limit(50);
  if (!rows.length) return [];
  const why = await db
    .select({
      mapId: reports.targetId,
      reasons: sql<string[]>`array_agg(distinct ${reports.reason})`,
    })
    .from(reports)
    .where(
      and(
        eq(reports.targetType, "map"),
        eq(reports.status, "actioned"),
        inArray(
          reports.targetId,
          rows.map((r) => r.mapId),
        ),
      ),
    )
    .groupBy(reports.targetId);
  const reasons = new Map(why.map((w) => [w.mapId, w.reasons]));
  return rows.map((r) => ({ ...r, reasons: reasons.get(r.mapId) ?? [] }));
}

export type ModAction = "approve" | "reject" | "remove" | "dismiss";

export async function act(
  db: DB,
  mod: { id: string; role: string },
  action: ModAction,
  target: { type: string; id: string },
  reason?: string,
) {
  if (!isModerator(mod)) throw new UserError("Moderators only.");
  if (action === "approve" || action === "reject") {
    const [m] = await db
      .select({ status: maps.status, ownerId: maps.ownerId })
      .from(maps)
      .where(eq(maps.id, target.id));
    if (!m || m.status !== "in_review") throw new UserError("That map isn't waiting for review.");
    await db
      .update(maps)
      .set({
        status: action === "approve" ? "ready" : "rejected",
        statusReason: action === "reject" ? (reason ?? "it breaks the community guidelines") : null,
      })
      .where(eq(maps.id, target.id));
    if (action === "approve")
      await db
        .insert(activity)
        .values({ id: newId(), actorId: m.ownerId, verb: "posted", mapId: target.id });
  }
  if (action === "remove" && target.type === "map") {
    const [m] = await db.select({ ownerId: maps.ownerId }).from(maps).where(eq(maps.id, target.id));
    await deleteMap(db, mod, target.id);
    // tell the poster in the app: what happened and how to challenge it (24 hours, by email)
    if (m && m.ownerId !== mod.id)
      await db
        .insert(notifications)
        .values({ id: newId(), userId: m.ownerId, kind: "map_removed", mapId: target.id });
  }
  if (action === "remove" || action === "dismiss") {
    const closed = await db
      .update(reports)
      .set({
        status: action === "remove" ? "actioned" : "dismissed",
        handledBy: mod.id,
        handledAt: new Date(),
      })
      .where(
        and(
          eq(reports.targetType, target.type),
          eq(reports.targetId, target.id),
          eq(reports.status, "open"),
        ),
      )
      .returning({ reporterId: reports.reporterId });
    if (closed.length)
      await db.insert(notifications).values(
        closed.map((c) => ({
          id: newId(),
          userId: c.reporterId,
          kind: "report_outcome",
          mapId: target.type === "map" ? target.id : null,
        })),
      );
  }
  await db.insert(modActions).values({
    id: newId(),
    moderatorId: mod.id,
    action,
    targetType: target.type,
    targetId: target.id,
    reason: reason?.slice(0, 500) ?? null,
  });
}

export async function closeTakedown(
  db: DB,
  mod: { id: string; role: string },
  id: string,
  status: "actioned" | "dismissed",
) {
  if (!isModerator(mod)) throw new UserError("Moderators only.");
  await db.update(takedowns).set({ status }).where(eq(takedowns.id, id));
  await db.insert(modActions).values({
    id: newId(),
    moderatorId: mod.id,
    action: `takedown_${status}`,
    targetType: "takedown",
    targetId: id,
  });
}
