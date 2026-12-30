/**
 * Username (handle) rules from PRODUCT_RULES "Handles":
 * 3–20 chars of a–z 0–9 . _, starts with a letter, no doubled or mixed separators, can't end with ".".
 * Case-insensitive. 1–2 letter handles are reserved; 3-letter handles are held back for later release.
 * Reserved and offensive words are blocked, and so are look-alikes of existing handles.
 * Every new handle is [name]mapfolk (2026-12-30), e.g. orbitmapfolk, centurymapfolk.
 */
import { and, eq, gt, isNull, ne, or } from "drizzle-orm";
import type { DB } from "@/db";
import { reservedHandles, users } from "@/db/schema";
import { HANDLE_PREFIX_MAX, HANDLE_SUFFIX, prefixOf, withSuffix } from "./handles-shared";

export { HANDLE_PREFIX_MAX, HANDLE_SUFFIX, prefixOf, withSuffix };

export type HandleProblem =
  | "too_short"
  | "too_long"
  | "bad_chars"
  | "must_start_with_letter"
  | "bad_separators"
  | "ends_with_dot"
  | "held_short"
  | "reserved"
  | "taken"
  | "looks_like_taken"
  | "needs_suffix";

export const HANDLE_MESSAGES: Record<HandleProblem, string> = {
  too_short: "At least 3 characters.",
  too_long: "20 characters at most.",
  bad_chars: "Use only letters, numbers, dots and underscores.",
  must_start_with_letter: "Start with a letter.",
  bad_separators: "No two dots or underscores in a row, and no “._” or “_.”.",
  ends_with_dot: "Can't end with a dot.",
  held_short: "3-letter usernames are held back for now. Try a longer one.",
  reserved: "That username is reserved.",
  taken: "That username is taken.",
  looks_like_taken: "That's too close to an existing username.",
  needs_suffix: `Pick at least 2 characters before “${HANDLE_SUFFIX}”, like orbit${HANDLE_SUFFIX}.`,
};

/** New handles must be [2+ chars]mapfolk. */
export function suffixProblem(handle: string): HandleProblem | null {
  return handle.endsWith(HANDLE_SUFFIX) && handle.length >= HANDLE_SUFFIX.length + 2
    ? null
    : "needs_suffix";
}

/** Words nobody can register: our own routes and brand, staff-sounding names, and a short offensive list. */
const RESERVED = new Set([
  // routes and system words
  "about",
  "admin",
  "api",
  "app",
  "auth",
  "blog",
  "c",
  "channels",
  "collections",
  "create",
  "dev",
  "explore",
  "following",
  "foryou",
  "help",
  "home",
  "invites",
  "join",
  "legal",
  "login",
  "logout",
  "m",
  "map",
  "maps",
  "new",
  "notifications",
  "onboarding",
  "privacy",
  "search",
  "settings",
  "signin",
  "signup",
  "static",
  "status",
  "support",
  "terms",
  "u",
  "upload",
  "uploads",
  "user",
  "users",
  "www",
  "null",
  "undefined",
  "root",
  // brand and staff
  "graticule",
  "pestren",
  "official",
  "staff",
  "team",
  "moderator",
  "mod",
  "mods",
  "security",
  "abuse",
  "copyright",
  "dmca",
  "press",
  "billing",
  "payments",
  "verified",
  "system",
  "bot",
  // offensive (kept short here; the reserved_handles table carries the full list)
  "nazi",
  "hitler",
  "rape",
  "porn",
  "nigger",
  "faggot",
  "retard",
]);

/** Look-alike key: same key = same-looking handle. Separators dropped, confusable letters merged. */
export function foldHandle(h: string): string {
  return h
    .toLowerCase()
    .replace(/[._]/g, "")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/0/g, "o")
    .replace(/[1il|]/g, "l")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/8/g, "b")
    .replace(/(.)\1+/g, "$1");
}

/** Shape checks only (no database). Returns the first problem, or null. */
export function handleShapeProblem(raw: string): HandleProblem | null {
  const h = raw.trim().toLowerCase();
  if (h.length < 3) return "too_short";
  if (h.length > 20) return "too_long";
  if (!/^[a-z0-9._]+$/.test(h)) return "bad_chars";
  if (!/^[a-z]/.test(h)) return "must_start_with_letter";
  if (/[._]{2}/.test(h)) return "bad_separators";
  if (h.endsWith(".")) return "ends_with_dot";
  if (h.length === 3) return "held_short";
  return null;
}

export function isReservedWord(h: string): boolean {
  const lower = h.toLowerCase();
  const folded = foldHandle(lower);
  for (const w of RESERVED) {
    if (lower === w || folded === foldHandle(w)) return true;
    // offensive words can't hide inside a longer handle
    if (
      w.length >= 4 &&
      ["nazi", "hitler", "rape", "porn", "nigger", "faggot", "retard"].includes(w) &&
      folded.includes(foldHandle(w))
    )
      return true;
  }
  return false;
}

export type HandleCheck =
  | { ok: true; handle: string }
  | { ok: false; problem: HandleProblem; message: string; suggestions: string[] };

/** Full check for the live username field. `selfId` lets people keep their own handle. */
export async function checkHandle(db: DB, raw: string, selfId?: string): Promise<HandleCheck> {
  const handle = raw.trim().toLowerCase();
  if (selfId) {
    // people keep the handle they already have, even from before the mapfolk rule
    const [me] = await db.select({ h: users.handle }).from(users).where(eq(users.id, selfId));
    if (me?.h === handle) return { ok: true, handle };
  }
  const problem =
    handleShapeProblem(handle) ??
    suffixProblem(handle) ??
    (isReservedWord(handle) ? "reserved" : null) ??
    (await dbProblem(db, handle, selfId));
  if (!problem) return { ok: true, handle };
  return {
    ok: false,
    problem,
    message: HANDLE_MESSAGES[problem],
    suggestions: await suggestHandles(db, handle, selfId),
  };
}

async function dbProblem(db: DB, handle: string, selfId?: string): Promise<HandleProblem | null> {
  const notSelf = selfId ? ne(users.id, selfId) : undefined;
  const [exact] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.handle, handle), notSelf))
    .limit(1);
  if (exact) return "taken";
  const [held] = await db
    .select({ h: reservedHandles.handle })
    .from(reservedHandles)
    .where(
      and(
        eq(reservedHandles.handle, handle),
        or(isNull(reservedHandles.heldUntil), gt(reservedHandles.heldUntil, new Date())),
      ),
    )
    .limit(1);
  if (held) return "reserved";
  const [alike] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.handleFold, foldHandle(handle)), notSelf))
    .limit(1);
  if (alike) return "looks_like_taken";
  return null;
}

/** Three free alternatives built from what the person typed, all ending in mapfolk. */
export async function suggestHandles(db: DB, wanted: string, selfId?: string): Promise<string[]> {
  let base = prefixOf(wanted.toLowerCase())
    .replace(/[^a-z0-9._]/g, "")
    .replace(/[._]{2,}/g, ".")
    .replace(/^[^a-z]+/, "")
    .replace(/[._]+$/, "");
  if (base.length < 2) base = "map";
  base = base.slice(0, HANDLE_PREFIX_MAX - 3);
  const year = new Date().getFullYear() % 100;
  const prefixes = [
    `${base}.`,
    `${base}_`,
    `${base}${year}`,
    `the${base}`,
    `${base}geo`,
    ...Array.from({ length: 6 }, (_, i) => `${base}${(i + 2) * 7}`),
  ];
  const out: string[] = [];
  for (const p of prefixes) {
    if (out.length === 3) break;
    const c = withSuffix(p.slice(0, HANDLE_PREFIX_MAX));
    if (handleShapeProblem(c) || suffixProblem(c) || isReservedWord(c)) continue;
    if (!(await dbProblem(db, c, selfId))) out.push(c);
  }
  return out;
}
