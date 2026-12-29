import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { storageOk } from "@/lib/storage";

/** J4: 200 when the database and the file store answer, 503 otherwise. No details leak. */
export async function GET() {
  const checks = { database: false, storage: false };
  try {
    await getDb().execute(sql`select 1`);
    checks.database = true;
    checks.storage = await storageOk(getDb());
  } catch {
    /* reported below */
  }
  const ok = checks.database && checks.storage;
  return Response.json(
    { ok, ...checks },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
