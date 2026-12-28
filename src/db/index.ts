/**
 * Database access. The app uses Neon's pooled connection over WebSockets (so transactions and
 * FOR UPDATE work); tests pass a PGlite database instead. Data functions take `db` as an argument.
 */
import { Pool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let cached: DB | undefined;

/** The shared app database (lazy, so builds without DATABASE_URL still work). */
export function getDb(): DB {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  cached = drizzle({
    client: new Pool({ connectionString: url, max: 5 }),
    schema,
  }) as unknown as DB;
  return cached;
}

export { schema };
