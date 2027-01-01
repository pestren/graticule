import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { DB } from "@/db";
import { collections, comments, follows, mapSources, maps, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { deleteAccount } from "./account-delete";
import { addComment, createCollection, saveMap, setLike } from "./maps";
import { follow } from "./social";
import { setCollectionFollow, setCommentVote } from "./votes";

const GONE = "0190f000-0000-7000-8000-00000000e001"; // the account being deleted
const STAY = "0190f000-0000-7000-8000-00000000e002";
const M1 = "0190f000-0000-7000-8000-0000000e0001"; // GONE's map
const M2 = "0190f000-0000-7000-8000-0000000e0002"; // STAY's map
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate maps, users, collections, karma_events cascade`);
  await db.insert(users).values([
    {
      id: GONE,
      clerkUserId: "g",
      handle: "gonemapfolk",
      onboardingStep: 6,
      email: "g@x.test",
      bio: "hi",
    },
    { id: STAY, clerkUserId: "s", handle: "staymapfolk", onboardingStep: 6 },
  ]);
  for (const [id, owner] of [
    [M1, GONE],
    [M2, STAY],
  ]) {
    await db.insert(maps).values({
      id,
      slug: id.slice(-4),
      ownerId: owner,
      kind: "image",
      type: "historic",
      title: "T",
      mediaKey: "seed/x.jpg",
    });
    await db.insert(mapSources).values({
      mapId: id,
      origin: "found",
      sourceUrl: "https://usgs.gov",
      maker: "USGS",
      license: "public_domain",
    });
    await db.update(maps).set({ status: "ready" }).where(eq(maps.id, id));
  }
});

it("removes a person's data and fixes the counts they touched", async () => {
  // GONE is active everywhere
  await setLike(db, GONE, M2, true);
  await saveMap(db, GONE, M2);
  const theirComment = await addComment(db, GONE, M2, "nice");
  const stayComment = await addComment(db, STAY, M2, "thanks");
  await setCommentVote(db, GONE, stayComment, true);
  const stayCol = await createCollection(db, STAY, { name: "Bay" });
  await setCollectionFollow(db, GONE, stayCol.id, true);
  await follow(db, GONE, STAY);
  await follow(db, STAY, GONE);

  await deleteAccount(db, GONE);

  const [u] = await db.select().from(users).where(eq(users.id, GONE));
  expect(u).toMatchObject({ status: "deleted", email: null, bio: null, handle: "gonemapfolk" });
  const [m1] = await db.select().from(maps).where(eq(maps.id, M1));
  expect(m1.status).toBe("deleted");
  const [m2] = await db.select().from(maps).where(eq(maps.id, M2));
  expect(m2.likeCount).toBe(0);
  expect((await db.select().from(comments).where(eq(comments.id, theirComment)))[0].status).toBe(
    "deleted",
  );
  expect((await db.select().from(comments).where(eq(comments.id, stayComment)))[0].score).toBe(0);
  expect(
    (await db.select().from(collections).where(eq(collections.id, stayCol.id)))[0].followerCount,
  ).toBe(0);
  expect(await db.select().from(collections).where(eq(collections.ownerId, GONE))).toHaveLength(0);
  expect(await db.select().from(follows)).toHaveLength(0); // there were 2
});
