/** Dev helper: print a fresh invite code from a handle. npx tsx --tsconfig tsconfig.json scripts/make-invite.mts mapfolk */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { createInvite } from "@/lib/invites";

const db = getDb();
const [u] = await db
  .select({ id: users.id })
  .from(users)
  .where(eq(users.handle, process.argv[2] ?? "ogmapfolk"));
if (!u) throw new Error("no such handle");
const { code, expiresAt } = await createInvite(db, u.id);
console.log(code, "expires", expiresAt.toISOString().slice(0, 10));
process.exit(0);
