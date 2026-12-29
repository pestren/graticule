/**
 * C6: with realistic row counts, the hot queries use the indexes from DATA_MODEL.md
 * instead of reading whole tables.
 */
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { testDb } from "@/test/pglite";

let db: DB;
const plan = async (q: ReturnType<typeof sql>) => {
  const r = (await db.execute(sql`explain ${q}`)) as unknown as {
    rows: Array<Record<string, string>>;
  };
  return r.rows.map((x) => Object.values(x)[0]).join("\n");
};

beforeAll(async () => {
  ({ db } = await testDb());
  await db.execute(sql`
    insert into users (id, clerk_user_id, handle)
    select ('0190f000-0000-7000-8000-' || lpad(g::text, 12, '0'))::uuid, 'u' || g, 'user' || g
    from generate_series(1, 2000) g`);
  // the "source before ready" trigger is checked elsewhere; bulk rows skip it here
  await db.execute(sql`alter table maps disable trigger maps_require_source`);
  await db.execute(sql`
    insert into maps (id, slug, owner_id, status, kind, type, title, created_at)
    select ('0190f001-0000-7000-8000-' || lpad(g::text, 12, '0'))::uuid, 'm' || g,
           ('0190f000-0000-7000-8000-' || lpad((1 + g % 2000)::text, 12, '0'))::uuid,
           case when g % 10 = 0 then 'pending' else 'ready' end, 'image',
           (array['historic','orbit','planet','farm','state','niche'])[1 + g % 6], 'Map ' || g,
           now() - (g || ' minutes')::interval
    from generate_series(1, 40000) g`);
  await db.execute(sql`
    insert into activity (id, actor_id, verb, map_id, created_at)
    select ('0190f002-0000-7000-8000-' || lpad(g::text, 12, '0'))::uuid,
           ('0190f000-0000-7000-8000-' || lpad((1 + g % 2000)::text, 12, '0'))::uuid, 'posted',
           ('0190f001-0000-7000-8000-' || lpad(g::text, 12, '0'))::uuid, now() - (g || ' minutes')::interval
    from generate_series(1, 40000) g`);
  await db.execute(sql`
    insert into notifications (id, user_id, kind, created_at)
    select ('0190f003-0000-7000-8000-' || lpad(g::text, 12, '0'))::uuid,
           ('0190f000-0000-7000-8000-' || lpad((1 + g % 2000)::text, 12, '0'))::uuid, 'followed', now()
    from generate_series(1, 20000) g`);
  await db.execute(sql`analyze`);
}, 240_000);

describe("feed queries use indexes (C6)", () => {
  it("Explore newest page", async () => {
    const p = await plan(
      sql`select id from maps where status = 'ready' and deleted_at is null order by created_at desc, id desc limit 31`,
    );
    expect(p).toMatch(/Index (Only )?Scan using maps_created_ready/);
    expect(p).not.toMatch(/Sort|Seq Scan/);
  });
  it("Explore by type", async () => {
    const p = await plan(
      sql`select id from maps where status = 'ready' and type = 'farm' and deleted_at is null order by created_at desc, id desc limit 31`,
    );
    expect(p).toMatch(/Index (Only )?Scan using maps_(type_)?created_ready/);
    expect(p).not.toMatch(/Sort|Seq Scan/);
  });
  it("a profile's maps", async () => {
    const p = await plan(
      sql`select id from maps where owner_id = '0190f000-0000-7000-8000-000000000007' order by created_at desc limit 120`,
    );
    expect(p).toMatch(/maps_owner_created/);
  });
  it("Following feed", async () => {
    const p = await plan(
      sql`select id from activity where actor_id in ('0190f000-0000-7000-8000-000000000007', '0190f000-0000-7000-8000-000000000008') order by created_at desc limit 21`,
    );
    expect(p).toMatch(/activity_actor_created/);
  });
  it("lightning panel", async () => {
    const p = await plan(
      sql`select id from notifications where user_id = '0190f000-0000-7000-8000-000000000007' order by created_at desc limit 20`,
    );
    expect(p).toMatch(/notifications_user_created/);
  });
});
