/**
 * Runs every migration in drizzle/ against an in-process Postgres (PGlite) with the same
 * extensions as Neon, then checks the rules the database must enforce on its own.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { vector } from "@electric-sql/pglite-pgvector";
import { postgis } from "@electric-sql/pglite-postgis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const id = (n: number) => `0190f000-0000-7000-8000-${String(n).padStart(12, "0")}`;

beforeAll(async () => {
  db = await PGlite.create({ extensions: { citext, pg_trgm, vector, postgis } });
  const dir = join(process.cwd(), "drizzle");
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    for (const stmt of readFileSync(join(dir, f), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await db.exec(stmt);
    }
  }
  await db.exec(
    `insert into users (id, clerk_user_id, handle) values ('${id(1)}','u1','mapfolk'), ('${id(2)}','u2','atlas')`,
  );
}, 120_000);

afterAll(async () => db?.close());

const fails = (sql: string) => expect(db.exec(sql)).rejects.toThrow();
const works = (sql: string) => expect(db.exec(sql)).resolves.toBeDefined();

describe("schema rules enforced by the database", () => {
  it("handles are unique ignoring case", () =>
    fails(`insert into users (id, clerk_user_id, handle) values ('${id(3)}','u3','MapFolk')`));

  it("handles must match the shape rule", () =>
    fails(`insert into users (id, clerk_user_id, handle) values ('${id(4)}','u4','9bad')`));

  it("at most 3 interests", () =>
    fails(`update users set interests = '{a,b,c,d}' where id = '${id(1)}'`));

  it("a map needs a valid type and a title of 1-80 chars", async () => {
    await fails(
      `insert into maps (id, slug, owner_id, kind, type, title) values ('${id(10)}','s10','${id(1)}','image','poster','x')`,
    );
    await fails(
      `insert into maps (id, slug, owner_id, kind, type, title) values ('${id(11)}','s11','${id(1)}','image','historic','${"x".repeat(81)}')`,
    );
    await works(
      `insert into maps (id, slug, owner_id, kind, type, title) values ('${id(12)}','s12','${id(1)}','image','historic','Milpitas 1961')`,
    );
  });

  it("descriptions allow at most one link", () =>
    fails(
      `insert into maps (id, slug, owner_id, kind, type, title, description) values ('${id(13)}','s13','${id(1)}','image','historic','t','see https://a.com and https://b.com')`,
    ));

  it("'I found it' needs a link and a maker; 'I made it' needs the rights attestation", async () => {
    await fails(
      `insert into map_sources (map_id, origin, license) values ('${id(12)}','found','unknown')`,
    );
    await fails(
      `insert into map_sources (map_id, origin, license) values ('${id(12)}','made','all_rights')`,
    );
    await works(
      `insert into map_sources (map_id, origin, license, rights_attested_at) values ('${id(12)}','made','all_rights', now())`,
    );
  });

  it("a map can't be ready without a source", async () => {
    await works(
      `insert into maps (id, slug, owner_id, kind, type, title) values ('${id(14)}','s14','${id(1)}','image','orbit','No source yet')`,
    );
    await fails(`update maps set status = 'ready' where id = '${id(14)}'`);
    await works(`update maps set status = 'ready' where id = '${id(12)}'`);
  });

  it("stores a footprint polygon and an embedding", () =>
    works(
      `update maps set bbox = 'SRID=4326;POLYGON((-121.95 37.40,-121.85 37.40,-121.85 37.47,-121.95 37.47,-121.95 37.40))', embedding = array_fill(0.1, array[512])::vector where id = '${id(12)}'`,
    ));

  it("one Profile collection per person", async () => {
    await works(
      `insert into collections (id, slug, owner_id, name, is_profile) values ('${id(20)}','c20','${id(1)}','Profile', true)`,
    );
    await fails(
      `insert into collections (id, slug, owner_id, name, is_profile) values ('${id(21)}','c21','${id(1)}','Profile 2', true)`,
    );
  });

  it("collections are public or private only", () =>
    fails(
      `insert into collections (id, slug, owner_id, name, visibility) values ('${id(22)}','c22','${id(1)}','x','unlisted')`,
    ));

  it("you can't follow yourself", () =>
    fails(`insert into follows (follower_id, followee_id) values ('${id(1)}','${id(1)}')`));

  it("karma for the same thing is counted once", async () => {
    const row = `('${id(30)}','${id(1)}',5,'source_confirmed','map','${id(12)}')`;
    await works(
      `insert into karma_events (id, user_id, delta, reason, ref_type, ref_id) values ${row}`,
    );
    await fails(
      `insert into karma_events (id, user_id, delta, reason, ref_type, ref_id) values ('${id(31)}','${id(1)}',5,'source_confirmed','map','${id(12)}')`,
    );
  });

  it("only the 10 report reasons, and one report per person per item", async () => {
    await fails(
      `insert into reports (id, reporter_id, target_type, target_id, reason) values ('${id(40)}','${id(2)}','map','${id(12)}','boring')`,
    );
    await works(
      `insert into reports (id, reporter_id, target_type, target_id, reason) values ('${id(41)}','${id(2)}','map','${id(12)}','copyright')`,
    );
    await fails(
      `insert into reports (id, reporter_id, target_type, target_id, reason) values ('${id(42)}','${id(2)}','map','${id(12)}','spam')`,
    );
  });
});
