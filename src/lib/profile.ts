/**
 * Settings › Profile (H2) and Feed & AI maps. Username changes follow the 30-day rule; the old
 * handle is held for 30 days so nobody can grab it to impersonate.
 */
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { reservedHandles, users } from "@/db/schema";
import { audit } from "./audit";
import { checkHandle, foldHandle } from "./handles";
import { isMapType } from "./map-types";
import { UserError } from "./maps";
import type { User } from "./users";

export const HANDLE_COOLDOWN_DAYS = 30;

export function nextHandleChange(u: Pick<User, "handleChangedAt">, now = new Date()): Date | null {
  if (!u.handleChangedAt) return null;
  const at = new Date(u.handleChangedAt.getTime() + HANDLE_COOLDOWN_DAYS * 864e5);
  return at > now ? at : null;
}

export type ProfileInput = {
  displayName?: string;
  handle?: string;
  bio?: string;
  linkUrl?: string;
  showLevel?: boolean;
};

export async function updateProfile(db: DB, u: User, p: ProfileInput) {
  const set: Partial<typeof users.$inferInsert> = {};
  if (p.displayName !== undefined) {
    const n = p.displayName.trim();
    if (n.length > 50) throw new UserError("Names are up to 50 characters.");
    set.displayName = n || null;
  }
  if (p.bio !== undefined) {
    const b = p.bio.trim();
    if (b.length > 160) throw new UserError("Bios are up to 160 characters.");
    set.bio = b || null;
  }
  if (p.linkUrl !== undefined) {
    const l = p.linkUrl.trim();
    if (l) {
      let url: URL;
      try {
        url = new URL(/^https?:\/\//.test(l) ? l : `https://${l}`);
      } catch {
        throw new UserError("That link doesn't look right.");
      }
      if (url.protocol !== "https:" && url.protocol !== "http:")
        throw new UserError("Links must be web addresses.");
      set.linkUrl = url.toString().slice(0, 200);
    } else set.linkUrl = null;
  }
  if (p.showLevel !== undefined) set.showLevel = !!p.showLevel;
  if (p.handle !== undefined && p.handle.trim().toLowerCase() !== u.handle) {
    const wait = nextHandleChange(u);
    if (wait)
      throw new UserError(
        `You can change your username again on ${wait.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`,
      );
    const c = await checkHandle(db, p.handle, u.id);
    if (!c.ok) throw new UserError(c.message);
    set.handle = c.handle;
    set.handleFold = foldHandle(c.handle);
    set.handleChangedAt = new Date();
    if (u.handle) {
      await db
        .insert(reservedHandles)
        .values({
          handle: u.handle,
          reason: "released",
          heldUntil: new Date(Date.now() + 30 * 864e5),
        })
        .onConflictDoNothing();
    }
  }
  if (Object.keys(set).length === 0) return;
  await db.update(users).set(set).where(eq(users.id, u.id));
  if (set.handle) await audit(db, u.id, "handle_changed", { from: u.handle, to: set.handle });
}

export async function updateFeedPrefs(
  db: DB,
  u: User,
  p: { interests?: string[]; aiPref?: string },
) {
  const set: Partial<typeof users.$inferInsert> = {};
  if (p.interests) {
    const clean = [...new Set(p.interests)].filter(isMapType);
    if (clean.length < 1) throw new UserError("Pick at least one.");
    if (clean.length > 3) throw new UserError("Pick up to 3.");
    set.interests = clean;
  }
  if (p.aiPref) {
    if (!["show", "blur", "hide"].includes(p.aiPref)) throw new UserError("Choose one option.");
    set.aiPref = p.aiPref;
  }
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, u.id));
}
