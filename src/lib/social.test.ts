import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { comments, maps, mapSources, notifications, reports, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import {
  addComment,
  listComments,
  createCollection,
  getMap,
  linkify,
  myCollections,
  savedBy,
  saveMap,
  similarMaps,
  setLike,
} from "./maps";
import { act, queue, recentlyRemoved } from "./moderation-queue";
import { hit, LIMITS } from "./rate-limit";
import {
  fileReport,
  follow,
  followingFeed,
  forYou,
  listNotifications,
  REPORT_REASONS,
} from "./social";

const A = "0190f000-0000-7000-8000-00000000a002";
const B = "0190f000-0000-7000-8000-00000000b002";
const MOD = "0190f000-0000-7000-8000-00000000c002";
let db: DB;
const mapId = (i: number) => `0190f000-0000-7000-8000-0000000a${String(i).padStart(4, "0")}`;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(
    sql`truncate maps, users, collections, reports, notifications, activity, rate_limits cascade`,
  );
  await db.insert(users).values([
    { id: A, clerkUserId: "a2", handle: "mapfolk", onboardingStep: 6, interests: ["orbit"] },
    { id: B, clerkUserId: "b2", handle: "shoreline", onboardingStep: 6, interests: ["historic"] },
    { id: MOD, clerkUserId: "m2", handle: "mod", onboardingStep: 6, role: "moderator" },
  ]);
  for (let i = 0; i < 20; i++) {
    await db.insert(maps).values({
      id: mapId(i),
      slug: `map-${i}`,
      ownerId: A,
      kind: "image",
      type: i % 2 ? "orbit" : "historic",
      title: `Map ${i}`,
      mediaKey: `seed/x-${i}.jpg`,
      createdAt: new Date(Date.now() - (20 - i) * 60_000),
    });
    await db.insert(mapSources).values({
      mapId: mapId(i),
      origin: "found",
      sourceUrl: "https://usgs.gov",
      maker: "USGS",
      license: "public_domain",
    });
    await db
      .update(maps)
      .set({ status: "ready" })
      .where(eq(maps.id, mapId(i)));
  }
});

describe("map page (F1–F4)", () => {
  it("shows ready maps to anyone and the source with it", async () => {
    const m = await getMap(db, "map-3", null);
    expect(m?.source?.maker).toBe("USGS");
    await db
      .update(maps)
      .set({ status: "in_review" })
      .where(eq(maps.id, mapId(3)));
    expect(await getMap(db, "map-3", { id: B, role: "member" })).toBeNull();
    expect(await getMap(db, "map-3", { id: A, role: "member" })).not.toBeNull();
    expect(await getMap(db, "map-3", { id: MOD, role: "moderator" })).not.toBeNull();
  });

  it("one like per person, repeats change nothing; saves show in Saved by, except private (F2)", async () => {
    expect(await setLike(db, B, mapId(1), true)).toEqual({ liked: true, likeCount: 1 });
    expect(await setLike(db, B, mapId(1), true)).toEqual({ liked: true, likeCount: 1 });
    expect(await setLike(db, MOD, mapId(1), true)).toEqual({ liked: true, likeCount: 2 });
    expect(await setLike(db, B, mapId(1), false)).toEqual({ liked: false, likeCount: 1 });
    expect(await setLike(db, B, mapId(1), false)).toEqual({ liked: false, likeCount: 1 });
    await setLike(db, MOD, mapId(1), false);
    // a map that's hidden for review (map-3 below) can't be liked by id
    await db
      .update(maps)
      .set({ status: "in_review" })
      .where(eq(maps.id, mapId(2)));
    await expect(setLike(db, B, mapId(2), true)).rejects.toThrow("isn't available");
    await db
      .update(maps)
      .set({ status: "ready" })
      .where(eq(maps.id, mapId(2)));
    const pub = await createCollection(db, B, { name: "Bay Area 1961" });
    const priv = await createCollection(db, B, { name: "Sanborn", private: true });
    await saveMap(db, B, mapId(1), pub.id);
    expect((await saveMap(db, B, mapId(1), pub.id)).saved).toBe(false); // twice is a no-op
    await saveMap(db, MOD, mapId(1)); // into MOD's Profile
    await saveMap(db, B, mapId(2), priv.id);
    const by = await savedBy(db, mapId(1));
    expect(by.people).toBe(2);
    expect(by.collections.map((c) => c.name)).toEqual(["Bay Area 1961"]);
    expect((await savedBy(db, mapId(2))).people).toBe(0);
    // as B: "you" plus the one other; B's private save shows only to B
    expect(await savedBy(db, mapId(1), B)).toMatchObject({ people: 1, me: true });
    expect(await savedBy(db, mapId(2), B)).toMatchObject({ people: 0, me: true });
    expect(await savedBy(db, mapId(2), MOD)).toMatchObject({ people: 0, me: false });
    const [m] = await db
      .select({ n: maps.saveCount })
      .from(maps)
      .where(eq(maps.id, mapId(1)));
    expect(m.n).toBe(2);
    const mine = await myCollections(db, B, mapId(1));
    expect(mine[0].isProfile).toBe(true);
    expect(mine.find((c) => c.name === "Bay Area 1961")?.has).toBe(true);
    await expect(saveMap(db, A, mapId(3), pub.id)).rejects.toThrow(/isn't yours/);
    // only the public save notifies the poster
    const notes = await db.select().from(notifications).where(eq(notifications.userId, A));
    expect(notes.filter((n) => n.kind === "saved_your_map")).toHaveLength(2);
  });

  it("stores comments as text and limits them to 1,000 characters (F3)", async () => {
    const xss = `<img src=x onerror=alert(1)> see https://example.com/a?b=1.`;
    await addComment(db, B, mapId(4), xss);
    const [c] = await db.select().from(comments);
    expect(c.body).toBe(xss);
    expect(linkify(c.body)).toEqual([
      { text: "<img src=x onerror=alert(1)> see " },
      { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" },
      { text: "." },
    ]);
    await expect(addComment(db, B, mapId(4), "x".repeat(1001))).rejects.toThrow(/1000/);
  });

  it("each comment is saved to its own map, and the newest always show past 50 (F3)", async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 55; i++) {
      ids.push(await addComment(db, B, mapId(5), `note ${i}`));
      // distinct times, so the order is certain
      await db
        .update(comments)
        .set({ createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)) })
        .where(eq(comments.id, ids[i - 1]));
    }
    await addComment(db, B, mapId(4), "on another map");
    const shown = await listComments(db, mapId(5));
    expect(shown).toHaveLength(50);
    expect(shown.at(-1)?.body).toBe("note 55"); // the newest is last, like a thread
    expect(shown[0].body).toBe("note 6");
    expect(shown.some((c) => c.body === "on another map")).toBe(false);
    const [m] = await db
      .select({ n: maps.commentCount })
      .from(maps)
      .where(eq(maps.id, mapId(5)));
    expect(m.n).toBe(55);
  });

  it("similar maps: 12, same type first, never itself (F4)", async () => {
    const s = await similarMaps(db, { id: mapId(1), type: "orbit" }, 12);
    expect(s).toHaveLength(12);
    expect(s.some((m) => m.slug === "map-1")).toBe(false);
    expect(s.slice(0, 9).every((m) => m.caption.startsWith("Orbit"))).toBe(true);
  });
});

describe("feeds (G1, G3, G5)", () => {
  it("For You puts picked types first and skips my own and saved maps", async () => {
    const f = await forYou(db, { id: B, interests: ["orbit"] }, 10);
    expect(f[0].caption.startsWith("Orbit")).toBe(true);
    await saveMap(db, B, mapId(19));
    const g = await forYou(db, { id: B, interests: ["orbit"] }, 30);
    expect(g.some((m) => m.slug === "map-19")).toBe(false);
    expect((await forYou(db, { id: A, interests: [] }, 30)).length).toBe(0);
  });

  it("Following shows activity of people I follow, with followed-back notifications", async () => {
    expect((await followingFeed(db, B)).items).toHaveLength(0);
    const col = await createCollection(db, A, { name: "Roofs and lots" });
    await saveMap(db, A, mapId(5), col.id);
    await follow(db, B, A);
    const feed = await followingFeed(db, B);
    expect(feed.items[0].what).toBe("saved 1 map");
    expect(feed.items[0].where).toBe("to Roofs and lots");
    await follow(db, A, B);
    const notes = await listNotifications(db, B);
    expect(notes[0].kind).toBe("followed_back");
    expect(notes[0].iFollow).toBe(true);
    await expect(follow(db, A, A)).rejects.toThrow();
  });
});

describe("reports and moderation (G8, J5, J1)", () => {
  it("has 10 reasons, blocks duplicates, and a moderator's action is logged", async () => {
    expect(REPORT_REASONS).toHaveLength(10);
    expect(await fileReport(db, B, { type: "map", id: mapId(6) }, "spam")).toBe("created");
    expect(await fileReport(db, B, { type: "map", id: mapId(6) }, "fake")).toBe("duplicate");
    await expect(fileReport(db, B, { type: "map", id: mapId(6) }, "nope")).rejects.toThrow();
    const q = await queue(db);
    expect(q.reports[0].map?.slug).toBe("map-6");
    await act(db, { id: MOD, role: "moderator" }, "remove", { type: "map", id: mapId(6) });
    const [r] = await db.select().from(reports);
    expect(r.status).toBe("actioned");
    const log = await db.execute(sql`select action from mod_actions`);
    expect((log as unknown as { rows: Array<{ action: string }> }).rows[0].action).toBe("remove");
    // the poster is told in the app
    const [owner] = await db
      .select({ o: maps.ownerId })
      .from(maps)
      .where(eq(maps.id, mapId(6)));
    expect(
      await db
        .select({ kind: notifications.kind, mapId: notifications.mapId })
        .from(notifications)
        .where(eq(notifications.userId, owner.o)),
    ).toContainEqual({ kind: "map_removed", mapId: mapId(6) });
    // it moves to "Removed — tell the poster", with what it was reported for
    expect(await recentlyRemoved(db)).toMatchObject([
      { slug: "map-6", reasons: ["spam"], handle: expect.any(String) },
    ]);
    await expect(
      act(db, { id: B, role: "member" }, "dismiss", { type: "map", id: mapId(7) }),
    ).rejects.toThrow(/Moderators/);
  });

  it("rate limits: the 21st report in a day is refused", async () => {
    for (let i = 0; i < LIMITS.report.max; i++)
      expect((await hit(db, "report", B)).allowed).toBe(true);
    expect((await hit(db, "report", B)).allowed).toBe(false);
  });
});
