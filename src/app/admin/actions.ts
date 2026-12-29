"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { audit } from "@/lib/audit";
import { UserError } from "@/lib/maps";
import { act, closeTakedown, isModerator, type ModAction } from "@/lib/moderation-queue";
import { enforce } from "@/lib/rate-limit";
import { getViewer } from "@/lib/viewer";
import { needsSecondFactor } from "./two-factor";

async function mod() {
  const v = await getViewer();
  if (!v || !isModerator(v)) throw new UserError("Moderators only.");
  if (needsSecondFactor(await auth())) throw new UserError("Sign in with two-factor first.");
  await enforce(getDb(), "modAction", v.id);
  return v;
}

export async function modAction(
  action: ModAction,
  target: { type: string; id: string },
  reason?: string,
) {
  try {
    const v = await mod();
    await act(getDb(), v, action, target, reason);
    await audit(getDb(), v.id, "mod_action", { action, ...target });
    revalidatePath("/admin");
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof UserError ? e.message : "Something went wrong.",
    };
  }
}

export async function takedownDone(id: string, status: "actioned" | "dismissed") {
  try {
    const v = await mod();
    await closeTakedown(getDb(), v, id, status);
    revalidatePath("/admin");
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof UserError ? e.message : "Something went wrong.",
    };
  }
}
