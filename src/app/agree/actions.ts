"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { audit } from "@/lib/audit";
import { requestFingerprint } from "@/lib/request-info";
import { TERMS_VERSION } from "@/lib/terms";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

/** A member agrees to the updated Terms (and confirms 18+); kept as an audit row, then on to the app. */
export async function agreeAction(adultAndAgrees: boolean) {
  const v = await getViewer();
  if (!v) redirect("/sign-in");
  if (v.onboardingStep < STEP.done) redirect("/onboarding");
  if (adultAndAgrees !== true) return { error: "Please tick the box to continue." };
  await audit(
    getDb(),
    v.id,
    "terms_accepted",
    { terms: TERMS_VERSION, adult: true },
    await requestFingerprint(),
  );
  redirect("/home");
}
