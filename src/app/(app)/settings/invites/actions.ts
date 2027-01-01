"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { audit } from "@/lib/audit";
import { createInvite, createPosterInvite, InviteRuleError, revokeInvite } from "@/lib/invites";
import { hit } from "@/lib/rate-limit";
import { requestFingerprint } from "@/lib/request-info";
import { requireMember } from "@/lib/viewer";

export async function createInviteAction(
  poster = false,
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const me = await requireMember();
  const db = getDb();
  try {
    if (!(await hit(db, "inviteCreate", me.id)).allowed)
      return { ok: false, error: "Slow down a little and try again in a minute." };
    // Poster invites: the database function itself refuses anyone who isn't an admin.
    const inv =
      poster === true ? await createPosterInvite(db, me.id) : await createInvite(db, me.id);
    await audit(
      db,
      me.id,
      "invite_created",
      { inviteId: inv.id, poster: poster === true },
      await requestFingerprint(),
    );
    revalidatePath("/settings/invites");
    return { ok: true, code: inv.code };
  } catch (e) {
    if (e instanceof InviteRuleError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function revokeInviteAction(inviteId: string) {
  const me = await requireMember();
  const db = getDb();
  const done = await revokeInvite(db, me.id, inviteId);
  if (done) await audit(db, me.id, "invite_revoked", { inviteId }, await requestFingerprint());
  revalidatePath("/settings/invites");
  return done;
}
