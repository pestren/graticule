import type { DB } from "@/db";
import { maps, takedowns } from "@/db/schema";
import { eq } from "drizzle-orm";
import { newId } from "./ids";
import { UserError } from "./maps";

export type TakedownInput = {
  mapSlug?: string;
  name: string;
  email: string;
  workUrl: string;
  statement: string;
  signature: string;
  goodFaith: boolean;
};

/** Copyright notice (the "Copyright" report reason goes here). Stored for a moderator. */
export async function fileTakedown(db: DB, t: TakedownInput) {
  const name = t.name.trim();
  const email = t.email.trim();
  if (!name || name.length > 120) throw new UserError("Add your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new UserError("Add an email we can reach you at.");
  if (!/^https?:\/\//.test(t.workUrl.trim()))
    throw new UserError("Add a link to your original work.");
  if (t.statement.trim().length < 20)
    throw new UserError("Describe the work and the problem in a sentence or two.");
  if (!t.signature.trim()) throw new UserError("Type your name as a signature.");
  if (!t.goodFaith) throw new UserError("Please confirm the good-faith statement.");
  let mapId: string | null = null;
  if (t.mapSlug) {
    const [m] = await db
      .select({ id: maps.id })
      .from(maps)
      .where(eq(maps.slug, t.mapSlug))
      .limit(1);
    mapId = m?.id ?? null;
  }
  await db.insert(takedowns).values({
    id: newId(),
    mapId,
    claimantName: name,
    claimantEmail: email,
    workUrl: t.workUrl.trim().slice(0, 500),
    statement: t.statement.trim().slice(0, 4000),
    signature: t.signature.trim().slice(0, 120),
  });
}
