"use server";

import { getDb } from "@/db";
import { users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { checkHandle } from "@/lib/handles";
import { InviteRuleError } from "@/lib/invites";
import {
  StepError,
  submitAiPref,
  submitHandle,
  submitInterests,
  submitInvite,
  type StepResult,
} from "@/lib/onboarding";
import { enforce, RateLimitedError } from "@/lib/rate-limit";
import { requestFingerprint } from "@/lib/request-info";
import { verifyTurnstile } from "@/lib/turnstile";
import { getViewer } from "@/lib/viewer";
import { eq } from "drizzle-orm";

async function viewerOrThrow() {
  const v = await getViewer();
  if (!v) throw new StepError("Please sign in again.");
  return v;
}

function fail(e: unknown): StepResult {
  if (e instanceof InviteRuleError || e instanceof RateLimitedError || e instanceof StepError)
    return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function inviteAction(
  code: string,
  turnstileToken: string | null,
): Promise<StepResult & { inviter?: string | null }> {
  try {
    const v = await viewerOrThrow();
    const fp = await requestFingerprint();
    if (!(await verifyTurnstile(turnstileToken, fp.ip)))
      return { ok: false, error: "Please complete the check and try again." };
    const db = getDb();
    const inviterId = await submitInvite(db, v, code, fp);
    const [inv] = await db
      .select({ handle: users.handle })
      .from(users)
      .where(eq(users.id, inviterId));
    return { ok: true, inviter: inv?.handle ?? null };
  } catch (e) {
    return fail(e);
  }
}

export async function checkHandleAction(handle: string) {
  const v = await viewerOrThrow();
  const db = getDb();
  await enforce(db, "handleCheck", v.id).catch(() => {
    throw new Error("Slow down a little.");
  });
  return checkHandle(db, handle, v.id);
}

/** Terms version people agree to; bump it with the "Last updated" date in docs/legal. */
const TERMS_VERSION = "2027-01-01";

export async function handleAction(handle: string, adultAndAgrees: boolean): Promise<StepResult> {
  try {
    // Graticule is for adults (TERMS 1): the box must be ticked, and we keep a record of it.
    if (adultAndAgrees !== true)
      return { ok: false, error: "Please confirm you're 18 or older and agree to the Terms." };
    const v = await viewerOrThrow();
    const r = await submitHandle(getDb(), v, handle);
    if (r.ok) await audit(getDb(), v.id, "terms_accepted", { terms: TERMS_VERSION, adult: true });
    return r;
  } catch (e) {
    return fail(e);
  }
}

export async function interestsAction(picks: string[]): Promise<StepResult> {
  try {
    return await submitInterests(getDb(), await viewerOrThrow(), picks);
  } catch (e) {
    return fail(e);
  }
}

export async function aiPrefAction(pref: string): Promise<StepResult> {
  try {
    return await submitAiPref(getDb(), await viewerOrThrow(), pref);
  } catch (e) {
    return fail(e);
  }
}
