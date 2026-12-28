/** Test helper: a fresh in-process Postgres with every migration applied, wrapped in Drizzle. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { vector } from "@electric-sql/pglite-pgvector";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import type { DB } from "@/db";
import * as schema from "@/db/schema";

export async function testDb(): Promise<{ db: DB; pg: PGlite }> {
  const pg = await PGlite.create({ extensions: { citext, pg_trgm, vector, postgis } });
  const dir = join(process.cwd(), "drizzle");
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    for (const stmt of readFileSync(join(dir, f), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await pg.exec(stmt);
    }
  }
  return { db: drizzle({ client: pg, schema }) as unknown as DB, pg };
}
