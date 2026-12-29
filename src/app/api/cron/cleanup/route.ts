import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { cleanupDrafts } from "@/lib/posting";

/** Daily (vercel.json cron): drafts never posted within 7 days are deleted with their files (I15). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want))
    return new Response("Unauthorized", { status: 401 });
  const deleted = await cleanupDrafts(getDb());
  return Response.json({ deleted });
}
