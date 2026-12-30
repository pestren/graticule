import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { comments, mapSources, maps, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { DAILY_CAP } from "./karma";
import { addComment, createCollection } from "./maps";
import { setCollectionFollow, setCommentVote } from "./votes";

const A = "0190f000-0000-7000-8000-00000000a003"; // writes the comment, owns the collection
const B = "0190f000-0000-7000-8000-00000000b003";
const C = "0190f000-0000-7000-8000-00000000c003";
const MAP = "0190f000-0000-7000-8000-0000000b0001";
let db: DB;

const karma = async (id: string) =>
  (await db.select({ k: users.karma }).from(users).where(eq(users.id, id)))[0].k;
const ledger = async (id: string) =>
  Number(
    (
      (await db.execute(
        sql`select coalesce(sum(delta),0)::int as s from karma_events where user_id = ${id}`,
      )) as unknown as { rows: Array<{ s: number }> }
    ).rows[0].s,
  );

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate maps, users, collections, karma_events cascade`);
  await db.insert(users).values([
    { id: A, clerkUserId: "a3", handle: "amapfolk", onboardingStep: 6 },
    { id: B, clerkUserId: "b3", handle: "bmapfolk", onboardingStep: 6 },
    { id: C, clerkUserId: "c3", handle: "cmapfolk", onboardingStep: 6 },
  ]);
  await db.insert(maps).values({
    id: MAP,
    slug: "m",
    ownerId: A,
    kind: "image",
    type: "historic",
    title: "M",
    mediaKey: "seed/x.jpg",
  });
  await db.insert(mapSources).values({
    mapId: MAP,
    origin: "found",
    sourceUrl: "https://usgs.gov",
    maker: "USGS",
    license: "public_domain",
  });
  await db.update(maps).set({ status: "ready" }).where(eq(maps.id, MAP));
});

describe("comment upvotes (+2 to the author)", () => {
  it("count once per person, pay the author once per person, and can't be farmed", async () => {
    const id = await addComment(db, A, MAP, "nice sheet");
    expect(await setCommentVote(db, B, id, true)).toEqual({ voted: true, score: 1 });
    expect(await setCommentVote(db, B, id, true)).toEqual({ voted: true, score: 1 }); // again: no-op
    expect(await karma(A)).toBe(2);
    // un-vote and vote again: the count follows, the karma does not pay twice
    expect(await setCommentVote(db, B, id, false)).toEqual({ voted: false, score: 0 });
    expect(await setCommentVote(db, B, id, true)).toEqual({ voted: true, score: 1 });
    expect(await karma(A)).toBe(2);
    // a second person is a second +2
    expect(await setCommentVote(db, C, id, true)).toEqual({ voted: true, score: 2 });
    expect(await karma(A)).toBe(4);
    expect(await ledger(A)).toBe(await karma(A));
  });

  it("refuses your own comment and hidden ones", async () => {
    const id = await addComment(db, A, MAP, "mine");
    await expect(setCommentVote(db, A, id, true)).rejects.toThrow(/own comment/);
    await db.update(comments).set({ status: "hidden" }).where(eq(comments.id, id));
    await expect(setCommentVote(db, B, id, true)).rejects.toThrow(/isn't available/);
    expect(await karma(A)).toBe(0);
  });
});

describe("collection follows (+3 to the owner)", () => {
  it("public only, never your own, paid once per person", async () => {
    const pub = await createCollection(db, A, { name: "Bay 1961" });
    const priv = await createCollection(db, A, { name: "Secret", private: true });
    expect(await setCollectionFollow(db, B, pub.id, true)).toEqual({
      following: true,
      followers: 1,
    });
    expect(await karma(A)).toBe(3);
    await setCollectionFollow(db, B, pub.id, false);
    expect(await setCollectionFollow(db, B, pub.id, true)).toEqual({
      following: true,
      followers: 1,
    });
    expect(await karma(A)).toBe(3);
    await expect(setCollectionFollow(db, A, pub.id, true)).rejects.toThrow(/your own/);
    await expect(setCollectionFollow(db, B, priv.id, true)).rejects.toThrow(/isn't available/);
    expect(await ledger(A)).toBe(await karma(A));
  });
});

it(`all earned karma together stops at ${DAILY_CAP} a day`, async () => {
  const people = Array.from({ length: 20 }, (_, i) => ({
    id: `0190f000-0000-7000-8000-0000000d${String(i).padStart(4, "0")}`,
    clerkUserId: `d${i}`,
    handle: `voter${i}mapfolk`,
    onboardingStep: 6,
  }));
  await db.insert(users).values(people);
  const id = await addComment(db, A, MAP, "popular");
  for (const p of people) await setCommentVote(db, p.id, id, true);
  expect(
    (await db.select({ s: comments.score }).from(comments).where(eq(comments.id, id)))[0].s,
  ).toBe(20);
  expect(await karma(A)).toBe(DAILY_CAP); // 20 × 2 = 40, capped at 30
  expect(await ledger(A)).toBe(DAILY_CAP);
});
