/**
 * Proves the invite limits hold under real concurrency: fires 10 create_invite calls at the same
 * moment against the database in .env.local (use the dev branch), then cleans up.
 * Run: npx tsx scripts/invite-race.mts
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { invites, users } from "@/db/schema";
import { newId } from "@/lib/ids";
import { createInvite } from "@/lib/invites";

const db = getDb();
const id = newId();
await db
  .insert(users)
  .values({ id, clerkUserId: `race-${id}`, createdAt: new Date(Date.now() - 30 * 864e5) });
try {
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => createInvite(db, id)));
  const ok = results.filter((r) => r.status === "fulfilled").length;
  const why = [
    ...new Set(
      results.flatMap((r) =>
        r.status === "rejected" ? [(r.reason as { code?: string }).code ?? String(r.reason)] : [],
      ),
    ),
  ];
  console.log(`10 parallel calls: ${ok} created, ${10 - ok} refused (${why.join(", ")})`);
  if (ok !== 5) process.exitCode = 1;
} finally {
  await db.delete(invites).where(eq(invites.inviterId, id));
  await db.delete(users).where(eq(users.id, id));
}
process.exit();
