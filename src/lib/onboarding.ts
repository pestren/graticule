/**
 * Sign-up steps 2–5 as plain functions over the database, so they're testable without Next.
 * Each step only applies when the person is on that step (no skipping ahead, no redoing).
 */
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { invites, notifications, users } from "@/db/schema";
import { audit } from "./audit";
import { checkHandle, foldHandle } from "./handles";
import { newId } from "./ids";
import { redeemInvite } from "./invites";
import { isMapType } from "./map-types";
import { enforce } from "./rate-limit";
import { STEP, type User } from "./users";

export type StepResult = { ok: true } | { ok: false; error: string; suggestions?: string[] };

export class StepError extends Error {}

function onStep(u: User, step: number) {
  if (u.onboardingStep !== step)
    throw new StepError("This step is already done. Refresh the page.");
}

export async function submitInvite(
  db: DB,
  u: User,
  code: string,
  ip: { ip: string; ipHash: string },
) {
  onStep(u, STEP.invite);
  await enforce(db, "inviteRedeemIp", ip.ipHash);
  await enforce(db, "inviteRedeemUser", u.id);
  const inviterId = await redeemInvite(db, code, u.id);
  await db
    .update(users)
    .set({ onboardingStep: STEP.username })
    .where(and(eq(users.id, u.id), eq(users.onboardingStep, STEP.invite)));
  await audit(db, u.id, "invite_redeemed", { inviterId }, ip);
  return inviterId;
}

export async function submitHandle(db: DB, u: User, raw: string): Promise<StepResult> {
  onStep(u, STEP.username);
  const check = await checkHandle(db, raw, u.id);
  if (!check.ok) return { ok: false, error: check.message, suggestions: check.suggestions };
  try {
    await db
      .update(users)
      .set({
        handle: check.handle,
        handleFold: foldHandle(check.handle),
        handleChangedAt: new Date(),
        onboardingStep: STEP.interests,
      })
      .where(and(eq(users.id, u.id), eq(users.onboardingStep, STEP.username)));
  } catch {
    // someone took it between the check and the save; the unique columns caught it
    const again = await checkHandle(db, raw, u.id);
    return {
      ok: false,
      error: "That username was just taken.",
      suggestions: again.ok ? [] : again.suggestions,
    };
  }
  await audit(db, u.id, "handle_set", { handle: check.handle });
  // tell whoever invited them, now there's a username to show
  const [inv] = await db
    .select({ inviterId: invites.inviterId })
    .from(invites)
    .where(eq(invites.usedBy, u.id))
    .limit(1);
  if (inv && inv.inviterId !== u.id)
    await db
      .insert(notifications)
      .values({ id: newId(), userId: inv.inviterId, kind: "invite_joined", actorId: u.id });
  return { ok: true };
}

export async function submitInterests(db: DB, u: User, picks: string[]): Promise<StepResult> {
  onStep(u, STEP.interests);
  const clean = [...new Set(picks)].filter(isMapType);
  if (clean.length < 1) return { ok: false, error: "Pick at least one." };
  if (clean.length > 3) return { ok: false, error: "Pick up to 3." };
  await db
    .update(users)
    .set({ interests: clean, onboardingStep: STEP.ai })
    .where(eq(users.id, u.id));
  return { ok: true };
}

export async function submitAiPref(db: DB, u: User, pref: string): Promise<StepResult> {
  onStep(u, STEP.ai);
  if (!["show", "blur", "hide"].includes(pref)) return { ok: false, error: "Choose one option." };
  await db.update(users).set({ aiPref: pref, onboardingStep: STEP.done }).where(eq(users.id, u.id));
  return { ok: true };
}
