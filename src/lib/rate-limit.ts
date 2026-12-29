/**
 * Fixed-window rate limits stored in Postgres (no Redis, DECISIONS D-22).
 * One upsert per check: the row for (key, window start) counts hits atomically.
 */
import { sql } from "drizzle-orm";
import type { DB } from "@/db";

export type Limit = { max: number; windowSec: number };

/** The limits from SECURITY §6, in one place. */
export const LIMITS = {
  inviteRedeemIp: { max: 5, windowSec: 600 },
  inviteRedeemUser: { max: 5, windowSec: 600 },
  inviteCreate: { max: 10, windowSec: 60 }, // per minute; the 25/5/12 rules live in the database
  handleCheck: { max: 60, windowSec: 60 },
  report: { max: 20, windowSec: 86400 },
  comment: { max: 30, windowSec: 3600 },
  commentBurst: { max: 5, windowSec: 60 },
  follow: { max: 200, windowSec: 86400 },
  save: { max: 300, windowSec: 3600 },
  linkFetch: { max: 20, windowSec: 3600 },
  uploadStart: { max: 20, windowSec: 3600 },
  search: { max: 120, windowSec: 60 },
  takedown: { max: 5, windowSec: 86400 },
  modAction: { max: 600, windowSec: 3600 },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;

/** Count one hit. Returns whether it's allowed and how many remain in this window. */
export async function hit(db: DB, name: LimitName, who: string, now = new Date()) {
  const { max, windowSec } = LIMITS[name];
  const bucket = new Date(Math.floor(now.getTime() / (windowSec * 1000)) * windowSec * 1000);
  const res = (await db.execute(sql`
    insert into rate_limits (key, bucket, hits) values (${`${name}:${who}`}, ${bucket.toISOString()}, 1)
    on conflict (key, bucket) do update set hits = rate_limits.hits + 1
    returning hits`)) as unknown as { rows: Array<{ hits: number }> };
  const hits = Number(res.rows[0].hits);
  return {
    allowed: hits <= max,
    remaining: Math.max(0, max - hits),
    resetAt: new Date(bucket.getTime() + windowSec * 1000),
  };
}

export class RateLimitedError extends Error {
  constructor(public resetAt: Date) {
    super("Too many tries. Please wait a few minutes and try again.");
  }
}

export async function enforce(db: DB, name: LimitName, who: string) {
  const r = await hit(db, name, who);
  if (!r.allowed) throw new RateLimitedError(r.resetAt);
  return r;
}
