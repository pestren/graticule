/**
 * J1: every limit from SECURITY §6 allows exactly its max in one window, refuses the next,
 * is counted per person, and opens again in the next window.
 */
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { testDb } from "@/test/pglite";
import { enforce, hit, LIMITS, RateLimitedError, type LimitName } from "./rate-limit";

let db: DB;
beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

describe("rate limits (J1)", () => {
  for (const name of Object.keys(LIMITS) as LimitName[]) {
    it(`${name}: ${LIMITS[name].max} per ${LIMITS[name].windowSec}s`, async () => {
      await db.execute(sql`truncate rate_limits`);
      const now = new Date("2026-12-29T12:00:00Z");
      const { max, windowSec } = LIMITS[name];
      // fill the window in one statement, then check the edge with the real function
      await db.execute(
        sql`insert into rate_limits (key, bucket, hits) values (${`${name}:alice`}, ${new Date(Math.floor(now.getTime() / (windowSec * 1000)) * windowSec * 1000).toISOString()}, ${max - 1})`,
      );
      expect((await hit(db, name, "alice", now)).allowed).toBe(true); // the max-th
      expect((await hit(db, name, "alice", now)).allowed).toBe(false); // one over
      expect((await hit(db, name, "bob", now)).allowed).toBe(true); // others unaffected
      const later = new Date(now.getTime() + windowSec * 1000);
      expect((await hit(db, name, "alice", later)).allowed).toBe(true); // next window
    });
  }
  it("enforce throws a readable error", async () => {
    await db.execute(sql`truncate rate_limits`);
    for (let i = 0; i < LIMITS.takedown.max; i++) await enforce(db, "takedown", "ip1");
    await expect(enforce(db, "takedown", "ip1")).rejects.toBeInstanceOf(RateLimitedError);
  });
});
