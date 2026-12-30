import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import {
  maps,
  mapSources,
  saves,
  collections,
  searchCounts,
  searchPeople,
  users,
} from "@/db/schema";
import { testDb } from "@/test/pglite";
import {
  countSearch,
  decodeCursor,
  encodeCursor,
  exploreMaps,
  searchMaps,
  topicShelves,
  trendingSearches,
  TOP_SHELVES,
} from "./explore";

const U = "0190f000-0000-7000-8000-0000000000e1";
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate maps, users, search_counts, search_people cascade`);
  await db.insert(users).values({ id: U, clerkUserId: "e1", handle: "mapfolk" });
  // 75 maps; groups of 5 share the same created_at, so the id tie-break matters
  const base = Date.now() - 864e5;
  for (let i = 0; i < 75; i++) {
    const id = `0190f000-0000-7000-8000-${String(i).padStart(12, "0")}`;
    await db.insert(maps).values({
      id,
      slug: `m-${i}`,
      ownerId: U,
      kind: "image",
      type: i % 3 === 0 ? "orbit" : "historic",
      title: `Map ${i}`,
      mediaKey: `seed/x-${i}.jpg`,
      width: 400,
      height: 300,
      createdAt: new Date(base + Math.floor(i / 5) * 60_000),
    });
    await db
      .insert(mapSources)
      .values({ mapId: id, origin: "made", license: "cc_by", rightsAttestedAt: new Date() });
    await db
      .update(maps)
      .set({ status: i === 7 ? "in_review" : "ready" })
      .where(sql`id = ${id}`);
  }
});

describe("Explore pages (E6)", () => {
  it("walks every ready map once, newest first, with no duplicates", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page: Awaited<ReturnType<typeof exploreMaps>> = await exploreMaps(db, { cursor });
      seen.push(...page.items.map((m) => m.slug));
      cursor = page.next;
      pages++;
    } while (cursor && pages < 10);
    expect(pages).toBe(3); // 74 ready maps, 30 a page
    expect(seen).toHaveLength(74);
    expect(new Set(seen).size).toBe(74);
    expect(seen).not.toContain("m-7"); // in review
    expect(seen[0]).toBe("m-74");
  });

  it("filters by type", async () => {
    const page = await exploreMaps(db, { type: "orbit", limit: 60 });
    expect(page.items).toHaveLength(25);
    expect(page.items.every((m) => m.caption.startsWith("Orbit"))).toBe(true);
  });

  it("a new post doesn't shift the next page", async () => {
    const first = await exploreMaps(db, {});
    await db.execute(sql`update maps set created_at = now() where slug = 'm-0'`);
    const second = await exploreMaps(db, { cursor: first.next });
    expect(second.items.map((m) => m.slug)).not.toContain(first.items[0]!.slug);
    expect(second.items[0]!.slug).not.toBe(first.items.at(-1)!.slug);
  });

  it("rejects broken cursors", () => {
    expect(decodeCursor("not-a-cursor")).toBeNull();
    expect(decodeCursor(encodeCursor(new Date(0), "x'; drop table maps"))).toBeNull();
  });
});

describe("trending searches (E7)", () => {
  const people = [
    "0190f000-0000-7000-8000-0000000000f1",
    "0190f000-0000-7000-8000-0000000000f2",
    "0190f000-0000-7000-8000-0000000000f3",
  ];
  beforeEach(async () => {
    for (const [i, id] of people.entries())
      await db.insert(users).values({ id, clerkUserId: `p${i}`, handle: `person${i}` });
    // a map the trending terms can find
    await db.insert(maps).values({
      id: "0190f000-0000-7000-8000-0000000007a1",
      slug: "sanborn-x",
      ownerId: U,
      kind: "image",
      type: "historic",
      title: "Sanborn fire map, Spokane",
    });
    await db.insert(mapSources).values({
      mapId: "0190f000-0000-7000-8000-0000000007a1",
      origin: "found",
      sourceUrl: "https://loc.gov/x",
      maker: "Sanborn Map Company",
      license: "public_domain",
    });
    await db.execute(sql`update maps set status = 'ready' where slug = 'sanborn-x'`);
  });
  it("counts each search, and trends a term once 3 different people search it", async () => {
    await countSearch(db, "  Sanborn   FIRE maps ", people[0]);
    await countSearch(db, "sanborn fire maps", people[0]);
    const rows = await db.select().from(searchCounts);
    expect(rows.find((r) => r.term === "sanborn fire maps")?.n).toBe(2);
    // one person searching twice is not a trend
    expect((await trendingSearches(db, 12))[0]).not.toBe("sanborn fire maps");
    await countSearch(db, "sanborn fire maps", people[1]);
    await countSearch(db, "sanborn fire maps", people[2]);
    const top = await trendingSearches(db, 12);
    expect(top[0]).toBe("sanborn fire maps");
    expect(top.filter((t) => t.toLowerCase() === "sanborn fire maps")).toHaveLength(1);
  });
  it("leaves out terms that find no map, blocked words, old and one-letter searches", async () => {
    for (const p of people) {
      await countSearch(db, "zzqx nothing here", p);
      await countSearch(db, "sanborn porn", p);
      await countSearch(db, "a", p);
    }
    await db.insert(searchPeople).values(
      people.map((userId) => ({
        term: "sanborn spokane",
        hour: new Date(Date.now() - 3 * 864e5),
        userId,
      })),
    );
    const top = await trendingSearches(db, 12);
    expect(top).not.toContain("zzqx nothing here");
    expect(top).not.toContain("sanborn porn");
    expect(top).not.toContain("sanborn spokane");
    expect(top).not.toContain("a");
  });
  it("tops up only with starter searches that find a map", async () => {
    const top = await trendingSearches(db, 12);
    expect(top).toContain("Sanborn fire maps");
    expect(top).not.toContain("Moon geology");
  });
});

describe("topics on Explore", () => {
  beforeEach(async () => {
    await db.execute(sql`update maps set status = 'ready'`);
    // tag a few: 10 about cities, 3 about rivers, 1 about islands
    await db.execute(
      sql`update maps set topics = '{cities}' where slug in (${sql.join(
        Array.from({ length: 10 }, (_, i) => sql`${`m-${i}`}`),
        sql`, `,
      )})`,
    );
    await db.execute(
      sql`update maps set topics = '{rivers,cities}' where slug in ('m-20','m-21','m-22')`,
    );
    await db.execute(sql`update maps set topics = '{islands}' where slug = 'm-30'`);
  });
  it("lists topics and types together, biggest first, with up to 8 newest maps each", async () => {
    const { top, more } = await topicShelves(db, { random: () => 0 });
    const all = [...top, ...more];
    const cities = all.find((s) => s.slug === "cities")!;
    expect(cities).toMatchObject({
      kind: "topic",
      label: "Cities & towns",
      count: 13,
      href: "/explore?topic=cities",
    });
    expect(cities.maps).toHaveLength(8);
    expect(all.find((s) => s.slug === "historic")).toMatchObject({ kind: "type", count: 50 });
    expect(top.length).toBeLessThanOrEqual(TOP_SHELVES);
    expect(top[0]!.count).toBeGreaterThanOrEqual(top.at(-1)!.count);
    expect(all.find((s) => s.slug === "islands")?.maps).toHaveLength(1);
    // no empty topics
    expect(all.find((s) => s.slug === "space")).toBeUndefined();
  });
  it("ranks a topic with new saves this week above a bigger quiet one", async () => {
    await db.execute(sql`update maps set created_at = now() - interval '30 days'`);
    const [c] = await db
      .insert(collections)
      .values({ id: "0190f000-0000-7000-8000-0000000000c1", ownerId: U, name: "x", slug: "x" })
      .returning();
    await db
      .insert(saves)
      .values({ collectionId: c!.id, mapId: "0190f000-0000-7000-8000-000000000030", userId: U });
    const { top } = await topicShelves(db);
    expect(top.findIndex((s) => s.slug === "islands")).toBeLessThan(
      top.findIndex((s) => s.slug === "cities"),
    );
  });
  it("filters Explore by topic", async () => {
    const r = await exploreMaps(db, { topic: "rivers" });
    expect(r.items.map((m) => m.slug).sort()).toEqual(["m-20", "m-21", "m-22"]);
  });
});

describe("search (E8)", () => {
  beforeEach(async () => {
    const id = "0190f000-0000-7000-8000-0000000005a1";
    await db.insert(maps).values({
      id,
      slug: "sanborn",
      ownerId: U,
      kind: "image",
      type: "historic",
      title: "Sanborn fire insurance map, San Jose 1950",
      description: "Block-by-block building outlines",
    });
    await db.insert(mapSources).values({
      mapId: id,
      origin: "found",
      sourceUrl: "https://loc.gov/x",
      maker: "Sanborn Map Company",
      license: "public_domain",
    });
    await db
      .update(maps)
      .set({ status: "ready" })
      .where(sql`id = ${id}`);
  });
  it("finds a map by words in its title", async () => {
    const r = await searchMaps(db, { q: "sanborn fire" });
    expect(r.items[0]?.slug).toBe("sanborn");
  });
  it("still finds it with a typo", async () => {
    const r = await searchMaps(db, { q: "Sanbron" });
    expect(r.items.map((m) => m.slug)).toContain("sanborn");
  });
  it("finds it by description words", async () => {
    const r = await searchMaps(db, { q: "building outlines" });
    expect(r.items.map((m) => m.slug)).toContain("sanborn");
  });
  it("respects the type filter and empty queries", async () => {
    expect((await searchMaps(db, { q: "sanborn", type: "orbit" })).items).toHaveLength(0);
    expect((await searchMaps(db, { q: " " })).items).toHaveLength(0);
  });
  it("treats odd input as text, not SQL", async () => {
    const r = await searchMaps(db, { q: "'); drop table maps; --" });
    expect(r.items).toHaveLength(0);
    expect((await exploreMaps(db, {})).items.length).toBeGreaterThan(0);
  });
});
