"use server";
/**
 * Server actions behind the map page, feeds and menus. Every action re-checks who is asking
 * (a signed-in, active member who finished sign-up) and applies the SECURITY §6 rate limits.
 */
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import {
  addComment,
  createCollection,
  deleteMap,
  saveMap,
  setLike,
  unsaveMap,
  UserError,
} from "@/lib/maps";
import { enforce, RateLimitedError } from "@/lib/rate-limit";
import { fileReport, follow, markAllRead, unfollow } from "@/lib/social";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";
import { audit } from "@/lib/audit";
import { editMap } from "@/lib/posting";
import { award } from "@/lib/karma";
import { setCollectionFollow, setCommentVote } from "@/lib/votes";

/** +1 karma for a day with a save or a comment (paid once a day). */
const streak = (userId: string) =>
  award(getDb(), userId, "daily_streak", {
    type: `day:${new Date().toISOString().slice(0, 10)}`,
    id: null,
  }).catch(() => 0);

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function member() {
  const v = await getViewer();
  if (!v || v.onboardingStep < STEP.done) throw new UserError("Please log in first.");
  if (v.status !== "active") throw new UserError("Your account can't do this right now.");
  return v;
}

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UserError || e instanceof RateLimitedError)
      return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function likeAction(mapId: string, on: boolean) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "save", v.id);
    return setLike(getDb(), v.id, mapId, on === true);
  });
}

export async function saveAction(mapId: string, collectionId?: string) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "save", v.id);
    const r = await saveMap(getDb(), v.id, mapId, collectionId);
    if (r.saved) await streak(v.id);
    return r;
  });
}

export async function unsaveAction(mapId: string, collectionId: string) {
  return run(async () => {
    const v = await member();
    await unsaveMap(getDb(), v.id, mapId, collectionId);
  });
}

export async function createCollectionAction(input: {
  name: string;
  private: boolean;
  description?: string;
  saveMapId?: string;
}) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "save", v.id);
    const c = await createCollection(getDb(), v.id, input);
    if (input.saveMapId) await saveMap(getDb(), v.id, input.saveMapId, c.id);
    return c;
  });
}

export async function commentAction(mapId: string, slug: string, body: string) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "commentBurst", v.id);
    await enforce(getDb(), "comment", v.id);
    const id = await addComment(getDb(), v.id, mapId, body);
    await streak(v.id);
    revalidatePath(`/m/${slug}`);
    return id;
  });
}

export async function reportAction(
  target: { type: "map" | "comment" | "user" | "collection"; id: string },
  reason: string,
  note?: string,
) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "report", v.id);
    const r = await fileReport(getDb(), v.id, target, reason, note);
    if (r === "created") await audit(getDb(), v.id, "report_filed", { ...target, reason });
    return r;
  });
}

export async function deleteMapAction(mapId: string) {
  return run(async () => {
    const v = await member();
    await deleteMap(getDb(), v, mapId);
    await audit(getDb(), v.id, "map_deleted", { mapId });
  });
}

export async function commentVoteAction(commentId: string, on: boolean) {
  return run(async () => {
    const v = await member();
    await enforce(getDb(), "save", v.id);
    return setCommentVote(getDb(), v.id, commentId, on === true);
  });
}

export async function collectionFollowAction(collectionId: string, on: boolean) {
  return run(async () => {
    const v = await member();
    if (on) await enforce(getDb(), "follow", v.id);
    return setCollectionFollow(getDb(), v.id, collectionId, on === true);
  });
}

export async function followAction(userId: string, on: boolean) {
  return run(async () => {
    const v = await member();
    if (on) {
      await enforce(getDb(), "follow", v.id);
      await follow(getDb(), v.id, userId);
    } else await unfollow(getDb(), v.id, userId);
    return on;
  });
}

export async function markReadAction() {
  return run(async () => {
    const v = await member();
    await markAllRead(getDb(), v.id);
  });
}

export async function editMapAction(mapId: string, slug: string, d: Parameters<typeof editMap>[3]) {
  return run(async () => {
    const v = await member();
    await editMap(getDb(), v, mapId, d);
    revalidatePath(`/m/${slug}`);
  });
}
