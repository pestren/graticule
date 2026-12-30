/**
 * Gives every map without topics up to 3, suggested from its title and description
 * (src/lib/topics.ts). Only fills empty ones, so it's safe to run twice. npm run db:topics
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { maps } from "@/db/schema";
import { suggestTopics } from "@/lib/topics";

const db = getDb();
const rows = await db
  .select({ id: maps.id, title: maps.title, description: maps.description })
  .from(maps)
  .where(sql`cardinality(${maps.topics}) = 0`);
let n = 0;
for (const r of rows) {
  const topics = suggestTopics(r.title, r.description);
  if (!topics.length) continue;
  await db.update(maps).set({ topics }).where(eq(maps.id, r.id));
  n++;
}
console.log(`Gave topics to ${n} of ${rows.length} maps that had none.`);
process.exit(0);
