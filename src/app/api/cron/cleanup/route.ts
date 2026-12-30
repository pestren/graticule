import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { lt, sql } from "drizzle-orm";
import { searchCounts, searchPeople } from "@/db/schema";
import { cleanupDrafts } from "@/lib/posting";

/**
 * Daily (vercel.json cron): drafts never posted within 7 days are deleted with their files (I15);
 * who-searched-what older than 3 days and search counts older than 30 days are dropped.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want))
    return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  const deleted = await cleanupDrafts(db);
  await db.delete(searchPeople).where(lt(searchPeople.hour, sql`now() - interval '3 days'`));
  await db.delete(searchCounts).where(lt(searchCounts.hour, sql`now() - interval '30 days'`));
  return Response.json({ deleted });
}
