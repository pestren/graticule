import { TEST_SECRET } from "@/test/secrets";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { invites, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import {
  createInvite,
  createPosterInvite,
  generateCode,
  hashCode,
  inviteStats,
  normalizeCode,
  redeemInvite,
  revokeInvite,
} from "./invites";

const SECRET = TEST_SECRET;
const A = "0190f000-0000-7000-8000-00000000000a";
const B = "0190f000-0000-7000-8000-00000000000b";
const C = "0190f000-0000-7000-8000-00000000000c";
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate invites, users cascade`);
  const old = new Date(Date.now() - 30 * 864e5);
  await db.insert(users).values([
    { id: A, clerkUserId: "a", handle: "alice", createdAt: old },
    { id: B, clerkUserId: "b", handle: "bob" },
    { id: C, clerkUserId: "c" },
  ]);
});

/** Backdate invites so the daily limit doesn't hide the other limits. */
async function backdateAll() {
  await db.execute(sql`update invites set created_at = now() - interval '2 days'`);
}

describe("invite codes", () => {
  it("look like ABCD-EFGH-JKMN with no look-alike characters", () => {
    const c = generateCode();
    expect(c).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  });
  it("match however they're typed", () => {
    expect(normalizeCode(" abcd efgh-jkmn ")).toBe("ABCDEFGHJKMN");
    expect(hashCode("abcd-efgh-jkmn", SECRET).equals(hashCode("ABCDEFGHJKMN", SECRET))).toBe(true);
  });
  it("are stored only as a hash", async () => {
    const { code } = await createInvite(db, A, SECRET);
    const rows = await db.select().from(invites);
    expect(JSON.stringify(rows)).not.toContain(code);
  });
});

describe("limits", () => {
  it("5 a day: 10 attempts in a row give exactly 5", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => createInvite(db, A, SECRET)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    const reasons = results
      .filter((r) => r.status === "rejected")
      .map((r) => (r as PromiseRejectedResult).reason.code);
    expect(new Set(reasons)).toEqual(new Set(["invite_limit_daily"]));
  });

  it("12 in the first week", async () => {
    for (let i = 0; i < 12; i++) {
      await createInvite(db, B, SECRET);
      await backdateAll();
    }
    await expect(createInvite(db, B, SECRET)).rejects.toMatchObject({
      code: "invite_limit_first_week",
    });
  });

  it("25 for life, and a cancelled unused code comes back", async () => {
    let lastId = "";
    for (let i = 0; i < 25; i++) {
      lastId = (await createInvite(db, A, SECRET)).id;
      await backdateAll();
    }
    await expect(createInvite(db, A, SECRET)).rejects.toMatchObject({
      code: "invite_limit_lifetime",
    });
    expect(await revokeInvite(db, A, lastId)).toBe(true);
    await expect(createInvite(db, A, SECRET)).resolves.toBeDefined();
    expect((await inviteStats(db, A)).left).toBe(0);
  });
});

describe("redeeming", () => {
  it("works once and records who invited whom", async () => {
    const { code } = await createInvite(db, A, SECRET);
    expect(await redeemInvite(db, code.toLowerCase(), C, SECRET)).toBe(A);
    await expect(redeemInvite(db, code, B, SECRET)).rejects.toMatchObject({ code: "invite_used" });
    const [c] = await db
      .execute(sql`select invited_by from users where id = ${C}`)
      .then((r) => (r as unknown as { rows: { invited_by: string }[] }).rows);
    expect(c.invited_by).toBe(A);
  });

  it("gives clear errors for unknown, expired, cancelled and own codes", async () => {
    await expect(redeemInvite(db, "ZZZZ-ZZZZ-ZZZZ", C, SECRET)).rejects.toMatchObject({
      code: "invite_not_found",
    });

    const exp = await createInvite(db, A, SECRET);
    await db.execute(
      sql`update invites set expires_at = now() - interval '1 minute' where id = ${exp.id}`,
    );
    await expect(redeemInvite(db, exp.code, C, SECRET)).rejects.toMatchObject({
      code: "invite_expired",
    });

    const rev = await createInvite(db, A, SECRET);
    await revokeInvite(db, A, rev.id);
    await expect(redeemInvite(db, rev.code, C, SECRET)).rejects.toMatchObject({
      code: "invite_revoked",
    });

    const own = await createInvite(db, A, SECRET);
    await expect(redeemInvite(db, own.code, A, SECRET)).rejects.toMatchObject({
      code: "invite_self",
    });
  });

  it("admins have no invite limits", async () => {
    await db.execute(sql`update users set role = 'admin' where id = ${A}`);
    for (let i = 0; i < 7; i++) await createInvite(db, A, SECRET);
    await db.execute(sql`update users set role = 'member' where id = ${A}`);
    await expect(createInvite(db, A, SECRET)).rejects.toMatchObject({ code: "invite_limit_daily" });
  });
});

describe("poster invites", () => {
  it("only admins can make them", async () => {
    await expect(createPosterInvite(db, A, SECRET)).rejects.toMatchObject({
      code: "invite_poster_admin_only",
    });
  });

  it("let the new member post, and ordinary invites don't", async () => {
    await db.execute(sql`update users set role = 'admin' where id = ${A}`);
    const poster = await createPosterInvite(db, A, SECRET);
    await redeemInvite(db, poster.code, B, SECRET);
    const plain = await createInvite(db, A, SECRET);
    await redeemInvite(db, plain.code, C, SECRET);
    const rows = await db.select({ id: users.id, canPost: users.canPost }).from(users);
    expect(rows.find((r) => r.id === B)?.canPost).toBe(true);
    expect(rows.find((r) => r.id === C)?.canPost).toBe(false);
    expect(poster.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 864e5);
  });

  it("stop at 25, and revoking an unused one frees it", async () => {
    await db.execute(sql`update users set role = 'admin' where id = ${A}`);
    const made = [];
    for (let i = 0; i < 25; i++) made.push(await createPosterInvite(db, A, SECRET));
    await expect(createPosterInvite(db, A, SECRET)).rejects.toMatchObject({
      code: "invite_poster_limit",
    });
    await revokeInvite(db, A, made[0].id);
    await expect(createPosterInvite(db, A, SECRET)).resolves.toBeTruthy();
  });
});
