/**
 * Invite codes. The code itself is shown once to the inviter and never stored: the database keeps
 * HMAC-SHA256(INVITE_HMAC_SECRET, code), so a leaked table can't be turned back into working codes.
 * Limits live in the database functions create_invite / redeem_invite (drizzle/0002_invites.sql).
 */
import { createHmac, randomInt } from "node:crypto";
import { and, count, desc, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { invites, users } from "@/db/schema";
import { newId } from "./ids";

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O, 1/I/L
export const INVITE_LIMITS = { lifetime: 25, daily: 5, firstWeek: 12, expiresDays: 14 } as const;
/** Poster invites (admins only, migration 0011): the new member may post before 100 karma. */
export const POSTER_INVITES = { total: 25, expiresDays: 30 } as const;

export type InviteError =
  | "invite_limit_lifetime"
  | "invite_limit_daily"
  | "invite_limit_first_week"
  | "invite_inviter_inactive"
  | "invite_not_found"
  | "invite_used"
  | "invite_revoked"
  | "invite_expired"
  | "invite_self"
  | "invite_poster_admin_only"
  | "invite_poster_limit";

export const INVITE_MESSAGES: Record<InviteError, string> = {
  invite_limit_lifetime: "You've used all 25 of your invites.",
  invite_limit_daily: "You can create 5 invites a day. Try again tomorrow.",
  invite_limit_first_week: "In your first week you can send 12 invites. More unlock after 7 days.",
  invite_inviter_inactive: "Your account can't send invites right now.",
  invite_not_found: "That code doesn't exist. Check for typos.",
  invite_used: "That code has already been used.",
  invite_revoked: "That code was cancelled by the person who sent it.",
  invite_expired: "That code has expired. Codes last 14 days, so ask for a new one.",
  invite_self: "You can't use your own invite.",
  invite_poster_admin_only: "Only admins can make poster invites.",
  invite_poster_limit: "All 25 poster invites have been made. Revoke an unused one to free it.",
};

export class InviteRuleError extends Error {
  constructor(public code: InviteError) {
    super(INVITE_MESSAGES[code]);
  }
}

/** Pull our RAISE EXCEPTION code out of a database error (drivers nest it differently). */
export function inviteErrorFrom(e: unknown): InviteError | null {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur; i++) {
    const msg = (cur as { message?: string }).message ?? "";
    const m = msg.match(/invite_[a-z_]+/);
    if (m && m[0] in INVITE_MESSAGES) return m[0] as InviteError;
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

export function generateCode(): string {
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** Uppercase and drop spaces and dashes, so "abcd efgh-jkmn" matches "ABCD-EFGH-JKMN". */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashCode(code: string, secret = process.env.INVITE_HMAC_SECRET): Buffer {
  if (!secret || secret.length < 32) throw new Error("INVITE_HMAC_SECRET is missing or too short");
  return createHmac("sha256", secret).update(normalizeCode(code)).digest();
}

async function callFn<T>(db: DB, query: ReturnType<typeof sql>): Promise<T> {
  try {
    const res = (await db.execute(query)) as unknown as { rows: Record<string, T>[] };
    return Object.values(res.rows[0])[0];
  } catch (e) {
    const code = inviteErrorFrom(e);
    if (code) throw new InviteRuleError(code);
    throw e;
  }
}

/** Create one invite. Returns the plain code (show it once) and when it expires. */
export async function createInvite(db: DB, inviterId: string, secret?: string) {
  const code = generateCode();
  const id = newId();
  const expiresAt = await callFn<string>(
    db,
    sql`select create_invite(${inviterId}::uuid, ${id}::uuid, ${hashCode(code, secret)}) as expires`,
  );
  return { id, code, expiresAt: new Date(expiresAt) };
}

/** Create a poster invite (admins only, 25 in all, lasts 30 days). Returns the plain code once. */
export async function createPosterInvite(db: DB, inviterId: string, secret?: string) {
  const code = generateCode();
  const id = newId();
  const expiresAt = await callFn<string>(
    db,
    sql`select create_poster_invite(${inviterId}::uuid, ${id}::uuid, ${hashCode(code, secret)}) as expires`,
  );
  return { id, code, expiresAt: new Date(expiresAt) };
}

/** Poster invites made so far, site-wide (unused revoked ones don't count). */
export async function posterInvitesMade(db: DB) {
  const [r] = await db
    .select({ n: count() })
    .from(invites)
    .where(
      and(eq(invites.canPost, true), or(isNull(invites.revokedAt), isNotNull(invites.usedAt))),
    );
  return r.n;
}

/** Use a code for a new member. Returns the inviter's id. */
export async function redeemInvite(db: DB, code: string, userId: string, secret?: string) {
  return callFn<string>(
    db,
    sql`select redeem_invite(${hashCode(code, secret)}, ${userId}::uuid) as inviter`,
  );
}

export async function revokeInvite(db: DB, inviterId: string, inviteId: string) {
  const rows = await db
    .update(invites)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(invites.id, inviteId),
        eq(invites.inviterId, inviterId),
        isNull(invites.usedAt),
        isNull(invites.revokedAt),
      ),
    )
    .returning({ id: invites.id });
  return rows.length === 1;
}

/** Numbers for the Invites page: "17 of 25 left, today 2/5, first week 9/12". */
export async function inviteStats(db: DB, userId: string) {
  const [u] = await db
    .select({ createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId));
  const counted = or(isNull(invites.revokedAt), isNotNull(invites.usedAt));
  const [[life], [today]] = await Promise.all([
    db
      .select({ n: count() })
      .from(invites)
      .where(and(eq(invites.inviterId, userId), counted)),
    db
      .select({ n: count() })
      .from(invites)
      .where(
        and(eq(invites.inviterId, userId), gte(invites.createdAt, sql`date_trunc('day', now())`)),
      ),
  ]);
  const inFirstWeek = !!u && u.createdAt.getTime() > Date.now() - 7 * 864e5;
  return {
    used: life.n,
    left: Math.max(0, INVITE_LIMITS.lifetime - life.n),
    today: today.n,
    inFirstWeek,
    firstWeekLeft: inFirstWeek ? Math.max(0, INVITE_LIMITS.firstWeek - life.n) : null,
  };
}

export async function listInvites(db: DB, userId: string) {
  return db
    .select({
      id: invites.id,
      createdAt: invites.createdAt,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      revokedAt: invites.revokedAt,
      canPost: invites.canPost,
      usedByHandle: users.handle,
    })
    .from(invites)
    .leftJoin(users, eq(users.id, invites.usedBy))
    .where(eq(invites.inviterId, userId))
    .orderBy(desc(invites.createdAt));
}
