/**
 * Karma ledger (PRODUCT_RULES "Karma and levels"). Karma is an append-only list of events;
 * users.karma is a cached sum kept in step in the same transaction.
 * - Each (user, reason, ref) pays once: the `karma_once` unique index makes a repeat a no-op.
 * - Earned karma is capped at 30 a day (moderator adjustments and seed grants are not capped).
 */
import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { karmaEvents, users } from "@/db/schema";
import { newId } from "./ids";

export const KARMA = {
  comment_upvote: 2,
  collection_follow: 3,
  source_confirmed: 5,
  daily_streak: 1,
} as const;
export const DAILY_CAP = 30;
export const POST_AT = 100;

export type KarmaReason = keyof typeof KARMA | "mod_adjust" | "seed";
export type Level = "explorer" | "contributor" | "cartographer" | "curator" | "steward";

export const LEVELS: Array<{ level: Level; label: string; at: number }> = [
  { level: "explorer", label: "Explorer", at: 0 },
  { level: "contributor", label: "Contributor", at: 100 },
  { level: "cartographer", label: "Cartographer", at: 500 },
  { level: "curator", label: "Curator", at: 2000 },
];

/** Steward is given by invite, never earned, so it is kept when karma changes. */
export function levelFor(karma: number, current?: string): Level {
  if (current === "steward") return "steward";
  let l: Level = "explorer";
  for (const x of LEVELS) if (karma >= x.at) l = x.level;
  return l;
}

export const levelLabel = (l: string) =>
  l === "steward" ? "Steward" : (LEVELS.find((x) => x.level === l)?.label ?? "Explorer");

/** Maps a person may post per day; null = no limit (admins). Poster-invite members skip the 100 karma. */
export const POSTER_DAILY = 10;
export function dailyPostLimit(u: {
  level: string;
  role: string;
  karma: number;
  canPost?: boolean;
}): number | null {
  if (u.role === "admin") return null;
  if (u.karma < POST_AT) return u.canPost ? POSTER_DAILY : 0;
  return u.level === "contributor" ? 3 : 10;
}

/** Add one karma event. Returns the points actually added (0 if already paid or over the cap). */
export async function award(
  db: DB,
  userId: string,
  reason: KarmaReason,
  ref: { type: string; id: string | null } = { type: "", id: null },
  opts: { delta?: number; day?: string } = {},
): Promise<number> {
  return db.transaction(async (tx) => {
    // Lock the person's row so two awards at once can't both slip under the cap.
    const [u] = await tx
      .select({ karma: users.karma, level: users.level })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!u) return 0;
    const day = opts.day ?? new Date().toISOString().slice(0, 10);
    let delta = opts.delta ?? (reason in KARMA ? KARMA[reason as keyof typeof KARMA] : 0);
    if (reason in KARMA) {
      const [{ today }] = await tx
        .select({ today: sql<number>`coalesce(sum(${karmaEvents.delta}), 0)::int` })
        .from(karmaEvents)
        .where(
          and(
            eq(karmaEvents.userId, userId),
            eq(karmaEvents.day, day),
            sql`${karmaEvents.reason} not in ('mod_adjust','seed')`,
          ),
        );
      delta = Math.min(delta, Math.max(0, DAILY_CAP - Number(today)));
    }
    if (delta === 0) return 0;
    // The unique index treats a null ref_id as distinct, so check refs without an id here.
    if (ref.id === null && reason !== "mod_adjust") {
      const [dup] = await tx
        .select({ id: karmaEvents.id })
        .from(karmaEvents)
        .where(
          and(
            eq(karmaEvents.userId, userId),
            eq(karmaEvents.reason, reason),
            eq(karmaEvents.refType, ref.type),
            sql`${karmaEvents.refId} is null`,
          ),
        )
        .limit(1);
      if (dup) return 0;
    }
    const inserted = await tx
      .insert(karmaEvents)
      .values({
        id: newId(),
        userId,
        delta,
        reason,
        refType: ref.type,
        refId: ref.id,
        day,
      })
      .onConflictDoNothing()
      .returning({ id: karmaEvents.id });
    if (inserted.length === 0) return 0;
    const karma = u.karma + delta;
    await tx
      .update(users)
      .set({ karma, level: levelFor(karma, u.level) })
      .where(eq(users.id, userId));
    return delta;
  });
}

/** The last events for the Settings › Profile karma row. */
export async function karmaHistory(db: DB, userId: string, limit = 10) {
  return db
    .select({
      delta: karmaEvents.delta,
      reason: karmaEvents.reason,
      createdAt: karmaEvents.createdAt,
    })
    .from(karmaEvents)
    .where(eq(karmaEvents.userId, userId))
    .orderBy(sql`${karmaEvents.createdAt} desc`)
    .limit(limit);
}
