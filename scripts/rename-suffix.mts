/**
 * One-off (2026-12-30): usernames moved from "…mapguy" to "…mapfolk". Renames every handle that
 * ends in "mapguy" (the house account @mapguy becomes @mapfolk) and holds the old name for 30 days
 * so nobody can grab it. Safe to run twice. npm run db:rename-suffix
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { eq, like } from "drizzle-orm";
import { getDb } from "@/db";
import { reservedHandles, users } from "@/db/schema";
import { foldHandle } from "@/lib/handles";

const OLD = "mapguy";
const NEW = "mapfolk";
const db = getDb();
const rows = await db
  .select({ id: users.id, handle: users.handle })
  .from(users)
  .where(like(users.handle, `%${OLD}`));
let n = 0;
for (const r of rows) {
  if (!r.handle) continue;
  const handle = r.handle.slice(0, -OLD.length) + NEW;
  if (handle.length > 20) {
    console.log(`Skipped one handle: "${handle}" would be over 20 characters.`);
    continue;
  }
  await db
    .update(users)
    .set({ handle, handleFold: foldHandle(handle) })
    .where(eq(users.id, r.id));
  await db
    .insert(reservedHandles)
    .values({ handle: r.handle, reason: "released", heldUntil: new Date(Date.now() + 30 * 864e5) })
    .onConflictDoNothing();
  n++;
}
console.log(`Renamed ${n} of ${rows.length} handles from …${OLD} to …${NEW}.`);
process.exit(0);
