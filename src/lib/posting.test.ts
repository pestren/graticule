import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { collections, karmaEvents, maps, mapSources, saves, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { award, dailyPostLimit, levelFor } from "./karma";
import { EICAR, sniff } from "./media-process";
import type { Classifier } from "./moderation";
import {
  cleanupDrafts,
  editMap,
  finishPost,
  processUpload,
  receiveFile,
  startUpload,
  validateDetails,
  type Details,
} from "./posting";
import { FetchRefused, isPrivateAddress, safeFetch } from "./safe-fetch";
import { deleteMap, getCollection } from "./maps";
import type { User } from "./users";

const A = "0190f000-0000-7000-8000-00000000a001";
const B = "0190f000-0000-7000-8000-00000000b001";
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);

beforeEach(async () => {
  await db.execute(sql`truncate maps, users, karma_events, media_objects, collections cascade`);
  await db.insert(users).values([
    {
      id: A,
      clerkUserId: "a",
      handle: "poster",
      karma: 150,
      level: "contributor",
      onboardingStep: 6,
      interests: ["historic"],
    },
    { id: B, clerkUserId: "b", handle: "newbie", karma: 38, onboardingStep: 6 },
  ]);
});

const me = async (id = A) => (await db.select().from(users).where(eq(users.id, id)))[0] as User;

/** A JPEG with EXIF GPS data, like a phone photo of a paper map. */
async function photoWithGps(seed = 0): Promise<Buffer> {
  const w = 640,
    h = 480;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < px.length; i += 3) {
    const x = (i / 3) % w;
    const y = Math.floor(i / 3 / w);
    px[i] = (x * 3 + seed * 40) % 256;
    px[i + 1] = (y * 2 + seed * 90) % 256;
    px[i + 2] = ((x ^ y) + seed * 17) % 256;
  }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } })
    .jpeg()
    .withExif({
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "37/1 26/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "121/1 54/1 0/1",
      },
    })
    .toBuffer();
}

const found: Details["source"] = {
  origin: "found",
  sourceUrl: "https://ngmdb.usgs.gov/topoview/",
  maker: "USGS",
  license: "public_domain",
};

async function upload(user: User, data: Buffer) {
  const s = await startUpload(db, user, {
    name: "milpitas.jpg",
    size: data.length,
    type: "image/jpeg",
  });
  await receiveFile(db, user, s.mapId, data);
  return s.mapId;
}

describe("karma ledger (H4)", () => {
  it("pays +1/+2/+3/+5, once per ref, and caps earned karma at 30 a day", async () => {
    const day = "2026-12-29";
    expect(await award(db, B, "daily_streak", { type: `day:${day}`, id: null }, { day })).toBe(1);
    expect(await award(db, B, "daily_streak", { type: `day:${day}`, id: null }, { day })).toBe(0);
    const ref = "0190f000-0000-7000-8000-0000000c0001";
    expect(await award(db, B, "source_confirmed", { type: "map", id: ref }, { day })).toBe(5);
    expect(await award(db, B, "source_confirmed", { type: "map", id: ref }, { day })).toBe(0); // no paying twice
    let total = 6;
    for (let i = 0; i < 12; i++) {
      total += await award(
        db,
        B,
        "collection_follow",
        { type: "follow", id: `0190f000-0000-7000-8000-0000000d00${String(i).padStart(2, "0")}` },
        { day },
      );
    }
    expect(total).toBe(30);
    expect(
      await award(
        db,
        B,
        "comment_upvote",
        { type: "c", id: "0190f000-0000-7000-8000-0000000e0001" },
        { day },
      ),
    ).toBe(0);
    // a new day earns again
    expect(
      await award(
        db,
        B,
        "comment_upvote",
        { type: "c", id: "0190f000-0000-7000-8000-0000000e0002" },
        { day: "2026-12-30" },
      ),
    ).toBe(2);
    const u = await me(B);
    expect(u.karma).toBe(38 + 30 + 2);
    const [{ s }] = await db
      .select({ s: sql<number>`sum(delta)::int` })
      .from(karmaEvents)
      .where(eq(karmaEvents.userId, B));
    expect(u.karma - 38).toBe(Number(s));
    expect(u.level).toBe("explorer");
  });
  it("levels and daily post limits follow PRODUCT_RULES", () => {
    expect(levelFor(99)).toBe("explorer");
    expect(levelFor(100)).toBe("contributor");
    expect(levelFor(500)).toBe("cartographer");
    expect(levelFor(5000, "steward")).toBe("steward");
    expect(dailyPostLimit({ level: "explorer", role: "member", karma: 38 })).toBe(0);
    expect(dailyPostLimit({ level: "contributor", role: "member", karma: 150 })).toBe(3);
    expect(dailyPostLimit({ level: "cartographer", role: "member", karma: 600 })).toBe(10);
    expect(dailyPostLimit({ level: "explorer", role: "admin", karma: 0 })).toBeNull();
    // joined with a poster invite: may post before 100 karma
    expect(dailyPostLimit({ level: "explorer", role: "member", karma: 0, canPost: true })).toBe(10);
    expect(dailyPostLimit({ level: "explorer", role: "member", karma: 0, canPost: false })).toBe(0);
  });
});

describe("posting (I1–I3, I6–I11, I14–I15)", () => {
  it("refuses posting at 38 karma on the server (I1)", async () => {
    await expect(
      startUpload(db, await me(B), { name: "x.jpg", size: 100, type: "image/jpeg" }),
    ).rejects.toThrow(/Not enough karma/);
  });

  it("refuses two files, wrong types and big files before upload (I3)", async () => {
    const u = await me();
    await expect(
      startUpload(db, u, { name: "a.jpg", size: 10, type: "image/jpeg", count: 2 }),
    ).rejects.toThrow("One map per post. Pick one.");
    await expect(
      startUpload(db, u, { name: "a.zip", size: 10, type: "application/zip" }),
    ).rejects.toThrow(/file type/);
    await expect(
      startUpload(db, u, { name: "a.jpg", size: 60 * 1024 * 1024, type: "image/jpeg" }),
    ).rejects.toThrow(/too big/);
  });

  it("re-encodes, removes GPS, makes 3 sizes, posts with a source, and stops the 4th post today (I2, I6, I10)", async () => {
    const u = await me();
    const original = await photoWithGps();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    for (let n = 0; n < 3; n++) {
      const id = await upload(u, await photoWithGps(n + 1));
      const p = await processUpload(db, u, id);
      expect(p.width).toBe(640);
      const out = await db.execute(
        sql`select key, data from media_objects where key like ${`m/${id}/%`} order by key`,
      );
      const rows = (out as unknown as { rows: Array<{ key: string; data: Uint8Array }> }).rows;
      expect(rows.map((r) => r.key)).toEqual([
        `m/${id}/1600.jpg`,
        `m/${id}/400.jpg`,
        `m/${id}/800.jpg`,
      ]);
      const meta = await sharp(Buffer.from(rows[0].data)).metadata();
      expect(meta.exif).toBeUndefined(); // GPS gone
      const r = await finishPost(db, u, id, {
        title: `Sheet ${n}`,
        type: "historic",
        source: found,
      });
      expect(r.status).toBe("ready");
      expect(r.today).toBe(n + 1);
    }
    await expect(
      startUpload(db, u, { name: "4.jpg", size: 100, type: "image/jpeg" }),
    ).rejects.toThrow("You've posted 3 today. Back tomorrow.");
    // the profile collection holds the posts
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(saves)
      .where(eq(saves.userId, A));
    expect(Number(n)).toBe(3);
  });

  it("rejects the EICAR test file (I7) and files that aren't images", async () => {
    const u = await me();
    const bad = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.from(EICAR),
      Buffer.alloc(64),
    ]);
    const id = await upload(u, bad);
    await expect(processUpload(db, u, id)).rejects.toThrow("The file failed the virus check.");
    const [m] = await db.select({ s: maps.status }).from(maps).where(eq(maps.id, id));
    expect(m.s).toBe("rejected");
    expect(sniff(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
  });

  it("finds a re-upload of a posted map (I8)", async () => {
    const u = await me();
    const img = await photoWithGps(7);
    const first = await upload(u, img);
    await processUpload(db, u, first);
    await finishPost(db, u, first, { title: "Original", type: "historic", source: found });
    const again = await upload(u, await sharp(img).resize(500).jpeg({ quality: 60 }).toBuffer());
    const p = await processUpload(db, u, again);
    expect(p.duplicate?.title).toBe("Original");
  });

  it("validates details the same way as the form (I9, I10)", () => {
    const base = { title: "A map", type: "historic", source: found } as Details;
    expect(() => validateDetails({ ...base, title: "x".repeat(81) })).toThrow(/80/);
    expect(() =>
      validateDetails({ ...base, description: "see https://a.com and https://b.com" }),
    ).toThrow("One link per post.");
    expect(() =>
      validateDetails({ ...base, source: { ...found, maker: " " } as Details["source"] }),
    ).toThrow(/maker/);
    expect(() =>
      validateDetails({ ...base, source: { origin: "made", attest: false, license: "cc_by" } }),
    ).toThrow(/rights/);
    expect(() => validateDetails({ ...base, type: "dragons" })).toThrow(/type/);
  });

  it("keeps up to 3 picked topics, or suggests them from the title when none are picked", async () => {
    const base = {
      title: "Boston rapid transit lines",
      type: "historic",
      source: found,
    } as Details;
    expect(
      validateDetails({ ...base, topics: ["islands", "x", "rivers", "space", "cities"] }).topics,
    ).toEqual(["islands", "rivers", "space"]);
    expect(validateDetails(base).topics).toEqual(["cities", "transit"]);
    const u = await me();
    const id = await upload(u, await photoWithGps(11));
    await processUpload(db, u, id);
    await finishPost(db, u, id, { ...base, topics: ["rivers"] });
    const [m] = await db.select({ t: maps.topics }).from(maps).where(eq(maps.id, id));
    expect(m!.t).toEqual(["rivers"]);
  });

  it("the database itself blocks a ready map without a source (I10)", async () => {
    await db.insert(maps).values({
      id: "0190f000-0000-7000-8000-0000000f0001",
      slug: "s",
      ownerId: A,
      kind: "image",
      type: "historic",
      title: "t",
    });
    await expect(
      db
        .update(maps)
        .set({ status: "ready" })
        .where(eq(maps.id, "0190f000-0000-7000-8000-0000000f0001")),
    ).rejects.toThrow();
  });

  it("holds unsure maps for review and rejects failures (I11)", async () => {
    const u = await me();
    const unsure: Classifier[] = [
      { name: "x", check: async () => ({ result: "unsure", reason: "test" }) },
    ];
    const fail: Classifier[] = [
      { name: "x", check: async () => ({ result: "fail", reason: "nudity" }) },
    ];
    const a = await upload(u, await photoWithGps(11));
    await processUpload(db, u, a);
    expect(
      (await finishPost(db, u, a, { title: "A", type: "historic", source: found }, unsure)).status,
    ).toBe("in_review");
    const b = await upload(u, await photoWithGps(12));
    await processUpload(db, u, b);
    const r = await finishPost(db, u, b, { title: "B", type: "historic", source: found }, fail);
    expect(r.status).toBe("rejected");
    expect(r.reason).toBe("nudity");
  });

  it("edits text and source later, and delete removes it from every collection (I14)", async () => {
    const u = await me();
    const id = await upload(u, await photoWithGps(21));
    await processUpload(db, u, id);
    await finishPost(db, u, id, { title: "Before", type: "historic", source: found });
    await editMap(db, u, id, {
      title: "After",
      type: "state",
      source: { origin: "made", attest: true, license: "cc_by" },
    });
    const [m] = await db.select().from(maps).where(eq(maps.id, id));
    expect([m.title, m.type]).toEqual(["After", "state"]);
    const [s] = await db.select().from(mapSources).where(eq(mapSources.mapId, id));
    expect(s.origin).toBe("made");
    await expect(
      editMap(db, await me(B), id, { title: "Hijack", type: "state", source: found }),
    ).rejects.toThrow(/Only the poster/);
    await deleteMap(db, u, id);
    const left = await db.select().from(saves).where(eq(saves.mapId, id));
    expect(left).toHaveLength(0);
    const [d] = await db.select({ s: maps.status }).from(maps).where(eq(maps.id, id));
    expect(d.s).toBe("deleted");
  });

  it("deletes drafts older than 7 days with their files (I15)", async () => {
    const u = await me();
    const id = await upload(u, await photoWithGps(31));
    expect(await cleanupDrafts(db, new Date(Date.now() + 6 * 864e5))).toBe(0);
    expect(await cleanupDrafts(db, new Date(Date.now() + 8 * 864e5))).toBe(1);
    expect(await db.select().from(maps).where(eq(maps.id, id))).toHaveLength(0);
    const files = await db.execute(sql`select count(*)::int as n from media_objects`);
    expect(Number((files as unknown as { rows: Array<{ n: number }> }).rows[0].n)).toBe(0);
  });
});

describe("link fetching (I16)", () => {
  it("refuses the cloud metadata address, http, and private ranges", async () => {
    await expect(safeFetch("http://169.254.169.254/latest/meta-data")).rejects.toThrow(
      FetchRefused,
    );
    await expect(safeFetch("https://169.254.169.254/latest/meta-data")).rejects.toThrow(
      "That address isn't allowed.",
    );
    await expect(safeFetch("https://127.0.0.1/")).rejects.toThrow("That address isn't allowed.");
    await expect(safeFetch("https://user:pw@example.com/")).rejects.toThrow(/login/);
    for (const ip of [
      "10.0.0.1",
      "172.16.5.4",
      "192.168.1.1",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateAddress(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "151.101.1.69", "2606:4700::1111"])
      expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe("private collections (F6)", () => {
  it("are a 404 for everyone but their owner", async () => {
    await db.insert(collections).values({
      id: "0190f000-0000-7000-8000-0000000c1001",
      slug: "secret",
      ownerId: A,
      name: "Sanborn",
      visibility: "private",
    });
    expect(await getCollection(db, "secret", A)).not.toBeNull();
    expect(await getCollection(db, "secret", B)).toBeNull();
    expect(await getCollection(db, "secret", null)).toBeNull();
  });
});
