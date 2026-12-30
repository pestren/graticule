/**
 * One-off (2026-12-30): the house account that owns the starter maps becomes @ogmapfolk, "OG Map
 * Folk", with the red pin as its picture, so it's plainly Graticule's own account and not a
 * person. Finds it by its seed id (old or new) or its old handle. Safe to run twice.
 * npm run db:house-account
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { inArray, or } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { foldHandle } from "@/lib/handles";

export const HOUSE = { handle: "ogmapfolk", name: "OG Map Folk", avatar: "/seed/ogmapfolk.png" };

const db = getDb();
const rows = await db
  .update(users)
  .set({
    clerkUserId: "seed_mapfolk",
    handle: HOUSE.handle,
    handleFold: foldHandle(HOUSE.handle),
    displayName: HOUSE.name,
    avatarUrl: HOUSE.avatar,
  })
  .where(
    or(
      inArray(users.clerkUserId, ["seed_mapguy", "seed_mapfolk"]),
      inArray(users.handle, ["mapguy", "mapfolk", HOUSE.handle]),
    ),
  )
  .returning({ id: users.id });
console.log(`House account is now @${HOUSE.handle} (${rows.length} row updated).`);
process.exit(0);
