import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { maps, mapSources, searchCounts, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import {
  countSearch,
  decodeCursor,
  encodeCursor,
  exploreMaps,
  searchMaps,
  trendingSearches,
} from "./explore";

const U = "0190f000-0000-7000-8000-0000000000e1";
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate maps, users, search_counts cascade`);
  await db.insert(users).values({ id: U, clerkUserId: "e1", handle: "mapguy" });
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
  it("counts a search in this hour and ranks it first", async () => {
    await countSearch(db, "  Sanborn   FIRE maps ");
    await countSearch(db, "sanborn fire maps");
    await countSearch(db, "lidar");
    const rows = await db.select().from(searchCounts);
    expect(rows.find((r) => r.term === "sanborn fire maps")?.n).toBe(2);
    const top = await trendingSearches(db, 12);
    expect(top[0]).toBe("sanborn fire maps");
    expect(top).toHaveLength(12);
    expect(top.filter((t) => t.toLowerCase() === "sanborn fire maps")).toHaveLength(1);
  });
  it("ignores old searches and one-letter searches", async () => {
    await db
      .insert(searchCounts)
      .values({ term: "old thing", hour: new Date(Date.now() - 3 * 864e5), n: 99 });
    await countSearch(db, "a");
    const top = await trendingSearches(db, 12);
    expect(top).not.toContain("old thing");
    expect(top).not.toContain("a");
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
