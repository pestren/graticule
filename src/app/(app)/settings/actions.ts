"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { UserError } from "@/lib/maps";
import { processImage, sniff } from "@/lib/media-process";
import { updateFeedPrefs, updateProfile, type ProfileInput } from "@/lib/profile";
import { putObject } from "@/lib/storage";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

type R = { ok: true } | { ok: false; error: string };

async function me() {
  const v = await getViewer();
  if (!v || v.onboardingStep < STEP.done) throw new UserError("Please log in first.");
  return v;
}
async function wrap(fn: () => Promise<void>): Promise<R> {
  try {
    await fn();
    revalidatePath("/settings", "layout");
    return { ok: true };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function saveProfileAction(p: ProfileInput) {
  return wrap(async () => updateProfile(getDb(), await me(), p));
}

export async function saveFeedAction(p: { interests?: string[]; aiPref?: string }) {
  return wrap(async () => updateFeedPrefs(getDb(), await me(), p));
}

/** Profile photo: re-encoded (no EXIF), 400 px, stored as a/<user id>/<time>.jpg. */
export async function avatarAction(form: FormData) {
  return wrap(async () => {
    const v = await me();
    const f = form.get("photo");
    if (!(f instanceof File)) throw new UserError("Pick a photo.");
    if (f.size > 4 * 1024 * 1024) throw new UserError("Photos can be up to 4 MB.");
    const buf = Buffer.from(await f.arrayBuffer());
    if (!sniff(buf)) throw new UserError("Use a JPG, PNG, WebP or AVIF photo.");
    const out = await processImage(buf).catch(() => {
      throw new UserError("We couldn't read that photo.");
    });
    const key = `a/${v.id}/${Date.now()}.jpg`;
    await putObject(getDb(), key, out.outputs[0].data, "image/jpeg");
    await getDb().update(users).set({ avatarKey: key }).where(eq(users.id, v.id));
  });
}
