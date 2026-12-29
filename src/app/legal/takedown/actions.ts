"use server";

import { getDb } from "@/db";
import { UserError } from "@/lib/maps";
import { enforce, RateLimitedError } from "@/lib/rate-limit";
import { requestFingerprint } from "@/lib/request-info";
import { fileTakedown, type TakedownInput } from "@/lib/takedown";

export async function takedownAction(
  t: TakedownInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const fp = await requestFingerprint();
    await enforce(getDb(), "takedown", fp.ipHash);
    await fileTakedown(getDb(), t);
    return { ok: true };
  } catch (e) {
    if (e instanceof UserError || e instanceof RateLimitedError)
      return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please email core@pestren.com instead." };
  }
}
