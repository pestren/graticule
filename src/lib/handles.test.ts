import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { reservedHandles, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { checkHandle, foldHandle, handleShapeProblem, isReservedWord, withSuffix } from "./handles";

// 40 handle cases: [input, expected problem or null]
const shape: Array<[string, string | null]> = [
  ["mapfolk", null],
  ["map.folk", null],
  ["map_folk", null],
  ["a.b_c.d", null],
  ["sanborn1950", null],
  ["MapFolk", null],
  ["  mapfolk  ", null],
  ["ab", "too_short"],
  ["", "too_short"],
  ["x", "too_short"],
  ["abc", "held_short"],
  ["a".repeat(21), "too_long"],
  ["a".repeat(20), null],
  ["map folk", "bad_chars"],
  ["map-folk", "bad_chars"],
  ["mapfölk", "bad_chars"],
  ["map@folk", "bad_chars"],
  ["1mapfolk", "must_start_with_letter"],
  ["_mapfolk", "must_start_with_letter"],
  [".mapfolk", "must_start_with_letter"],
  ["map..folk", "bad_separators"],
  ["map__folk", "bad_separators"],
  ["map._folk", "bad_separators"],
  ["map_.folk", "bad_separators"],
  ["mapfolk.", "ends_with_dot"],
  ["mapfolk_", null],
];

const reserved: Array<[string, boolean]> = [
  ["admin", true],
  ["Graticule", true],
  ["grat1cule", true],
  ["explore", true],
  ["support", true],
  ["sup.port", true],
  ["supporter", false],
  ["mapadmin", false],
  ["xxnazixx", true],
  ["cartographer", false],
];

let db: DB;
beforeAll(async () => {
  ({ db } = await testDb());
  await db.insert(users).values({
    id: "0190f000-0000-7000-8000-000000000001",
    clerkUserId: "u1",
    handle: "mapfolk",
    handleFold: foldHandle("mapfolk"),
  });
  await db.insert(users).values({
    id: "0190f000-0000-7000-8000-000000000003",
    clerkUserId: "u3",
    handle: "orbitmapfolk",
    handleFold: foldHandle("orbitmapfolk"),
  });
  await db.insert(reservedHandles).values({
    handle: "oldnamemapfolk",
    reason: "released",
    heldUntil: new Date(Date.now() + 864e5),
  });
}, 120_000);

describe("handle shape", () => {
  it.each(shape)("%j → %s", (input, expected) => expect(handleShapeProblem(input)).toBe(expected));
});

describe("reserved words", () => {
  it.each(reserved)("%j reserved: %s", (input, expected) =>
    expect(isReservedWord(input)).toBe(expected),
  );
});

describe("against the database", () => {
  it("taken, ignoring case", async () =>
    expect(await checkHandle(db, "ORBITMAPFOLK")).toMatchObject({ ok: false, problem: "taken" }));
  it("people type their part; mapfolk is added: ankita, ankita_, ankita.", async () => {
    for (const part of ["ankita", "ankita_", "ankita."])
      expect(await checkHandle(db, withSuffix(part))).toEqual({
        ok: true,
        handle: `${part}mapfolk`,
      });
  });
  it("new handles must be [2+ chars]mapfolk", async () => {
    for (const h of ["sanborn.fan", "xmapfolk", "mapfolk", "mapfolkorbit"])
      expect(await checkHandle(db, h)).toMatchObject({ ok: false, problem: "needs_suffix" });
  });
  it("look-alikes are blocked", async () => {
    for (const h of ["orbit.mapfolk", "orbittmapfolk", "orb1tmapfolk", "orbit_mapfolk"]) {
      expect(await checkHandle(db, h)).toMatchObject({ ok: false, problem: "looks_like_taken" });
    }
  });
  it("an old handle is held for 30 days", async () =>
    expect(await checkHandle(db, "oldnamemapfolk")).toMatchObject({
      ok: false,
      problem: "reserved",
    }));
  it("you can keep your own handle", async () =>
    expect(await checkHandle(db, "mapfolk", "0190f000-0000-7000-8000-000000000001")).toEqual({
      ok: true,
      handle: "mapfolk",
    }));
  it("a free handle passes", async () =>
    expect(await checkHandle(db, "Sanborn.MapFolk")).toEqual({
      ok: true,
      handle: "sanborn.mapfolk",
    }));
  it("gives 3 valid, free suggestions, all ending in mapfolk", async () => {
    const r = await checkHandle(db, "orbitmapfolk");
    if (r.ok) throw new Error("expected a problem");
    expect(r.suggestions).toHaveLength(3);
    for (const s of r.suggestions) {
      expect(s.endsWith("mapfolk")).toBe(true);
      expect(await checkHandle(db, s)).toMatchObject({ ok: true });
    }
  });
  it("the database rejects a second look-alike even if the app check is skipped", async () => {
    await expect(
      db.execute(
        sql`insert into users (id, clerk_user_id, handle, handle_fold) values ('0190f000-0000-7000-8000-000000000002','u2','rnapfolk','mapfolk')`,
      ),
    ).rejects.toThrow();
  });
});
