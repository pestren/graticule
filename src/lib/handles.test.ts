import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { reservedHandles, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { checkHandle, foldHandle, handleShapeProblem, isReservedWord } from "./handles";

// 40 handle cases: [input, expected problem or null]
const shape: Array<[string, string | null]> = [
  ["mapguy", null],
  ["map.guy", null],
  ["map_guy", null],
  ["a.b_c.d", null],
  ["sanborn1950", null],
  ["MapGuy", null],
  ["  mapguy  ", null],
  ["ab", "too_short"],
  ["", "too_short"],
  ["x", "too_short"],
  ["abc", "held_short"],
  ["a".repeat(21), "too_long"],
  ["a".repeat(20), null],
  ["map guy", "bad_chars"],
  ["map-guy", "bad_chars"],
  ["mapgüy", "bad_chars"],
  ["map@guy", "bad_chars"],
  ["1mapguy", "must_start_with_letter"],
  ["_mapguy", "must_start_with_letter"],
  [".mapguy", "must_start_with_letter"],
  ["map..guy", "bad_separators"],
  ["map__guy", "bad_separators"],
  ["map._guy", "bad_separators"],
  ["map_.guy", "bad_separators"],
  ["mapguy.", "ends_with_dot"],
  ["mapguy_", null],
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
    handle: "mapguy",
    handleFold: foldHandle("mapguy"),
  });
  await db.insert(users).values({
    id: "0190f000-0000-7000-8000-000000000003",
    clerkUserId: "u3",
    handle: "orbitmapguy",
    handleFold: foldHandle("orbitmapguy"),
  });
  await db.insert(reservedHandles).values({
    handle: "oldnamemapguy",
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
    expect(await checkHandle(db, "ORBITMAPGUY")).toMatchObject({ ok: false, problem: "taken" }));
  it("new handles must be [2+ chars]mapguy", async () => {
    for (const h of ["sanborn.fan", "xmapguy", "mapguy", "mapguyorbit"])
      expect(await checkHandle(db, h)).toMatchObject({ ok: false, problem: "needs_suffix" });
  });
  it("look-alikes are blocked", async () => {
    for (const h of ["orbit.mapguy", "orbittmapguy", "orb1tmapguy", "orbit_mapguy"]) {
      expect(await checkHandle(db, h)).toMatchObject({ ok: false, problem: "looks_like_taken" });
    }
  });
  it("an old handle is held for 30 days", async () =>
    expect(await checkHandle(db, "oldnamemapguy")).toMatchObject({
      ok: false,
      problem: "reserved",
    }));
  it("you can keep your own handle", async () =>
    expect(await checkHandle(db, "mapguy", "0190f000-0000-7000-8000-000000000001")).toEqual({
      ok: true,
      handle: "mapguy",
    }));
  it("a free handle passes", async () =>
    expect(await checkHandle(db, "Sanborn.MapGuy")).toEqual({
      ok: true,
      handle: "sanborn.mapguy",
    }));
  it("gives 3 valid, free suggestions, all ending in mapguy", async () => {
    const r = await checkHandle(db, "orbitmapguy");
    if (r.ok) throw new Error("expected a problem");
    expect(r.suggestions).toHaveLength(3);
    for (const s of r.suggestions) {
      expect(s.endsWith("mapguy")).toBe(true);
      expect(await checkHandle(db, s)).toMatchObject({ ok: true });
    }
  });
  it("the database rejects a second look-alike even if the app check is skipped", async () => {
    await expect(
      db.execute(
        sql`insert into users (id, clerk_user_id, handle, handle_fold) values ('0190f000-0000-7000-8000-000000000002','u2','rnapguy','mapguy')`,
      ),
    ).rejects.toThrow();
  });
});
