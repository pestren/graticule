/**
 * Our `users` row for a Clerk account. Created on first sign-in (and by the Clerk webhook, whichever
 * comes first), so the app never depends on the webhook arriving.
 */
import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { users, webhookEvents } from "@/db/schema";
import { audit } from "./audit";
import { newId } from "./ids";

export type User = typeof users.$inferSelect;

/** Sign-up steps (PRODUCT_RULES "Joining"). 1 is "signed in with Clerk", 6 is done. */
export const STEP = { signedIn: 1, invite: 2, username: 3, interests: 4, ai: 5, done: 6 } as const;

export type ClerkProfile = {
  clerkUserId: string;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
};

function adminEmails(): Set<string> {
  return new Set(
    (process.env.GRATICULE_ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Insert or refresh the row for a Clerk user. Admin emails skip the invite step (the founder has no inviter). */
export async function upsertUser(db: DB, p: ClerkProfile): Promise<User> {
  const isAdmin = !!p.email && adminEmails().has(p.email.toLowerCase());
  const [row] = await db
    .insert(users)
    .values({
      id: newId(),
      clerkUserId: p.clerkUserId,
      email: p.email ?? null,
      displayName: p.displayName ?? null,
      avatarUrl: p.avatarUrl ?? null,
      role: isAdmin ? "admin" : "member",
      onboardingStep: isAdmin ? STEP.username : STEP.invite,
    })
    .onConflictDoUpdate({
      target: users.clerkUserId,
      set: {
        email: sql`coalesce(excluded.email, ${users.email})`,
        avatarUrl: sql`coalesce(${users.avatarUrl}, excluded.avatar_url)`,
        displayName: sql`coalesce(${users.displayName}, excluded.display_name)`,
        // an email added to GRATICULE_ADMIN_EMAILS later still makes that account an admin at its
        // next sign-in (never the other way round: removing one is done by hand)
        ...(isAdmin
          ? { role: sql`case when ${users.role} = 'member' then 'admin' else ${users.role} end` }
          : {}),
      },
    })
    .returning();
  return row;
}

/** A member whose email is on the admin list (added after they joined) becomes an admin. */
export async function promoteListedAdmin(db: DB, u: User): Promise<User> {
  if (u.role !== "member" || !u.email || !adminEmails().has(u.email.toLowerCase())) return u;
  const [row] = await db
    .update(users)
    .set({ role: "admin" })
    .where(and(eq(users.id, u.id), eq(users.role, "member")))
    .returning();
  return row ?? u;
}

export async function userByClerkId(db: DB, clerkUserId: string): Promise<User | undefined> {
  const [row] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
  return row;
}

type ClerkUserEvent = {
  type: string;
  data: {
    id: string;
    image_url?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    primary_email_address_id?: string | null;
    email_addresses?: Array<{ id: string; email_address: string }>;
  };
};

/** Apply a verified Clerk webhook event. Returns false when the event was already handled (replay). */
export async function handleClerkEvent(
  db: DB,
  eventId: string,
  evt: ClerkUserEvent,
): Promise<boolean> {
  const fresh = await db
    .insert(webhookEvents)
    .values({ provider: "clerk", eventId })
    .onConflictDoNothing()
    .returning({ id: webhookEvents.eventId });
  if (fresh.length === 0) return false;

  if (evt.type === "user.created" || evt.type === "user.updated") {
    const d = evt.data;
    const email =
      d.email_addresses?.find((e) => e.id === d.primary_email_address_id)?.email_address ?? null;
    const name = [d.first_name, d.last_name].filter(Boolean).join(" ") || null;
    await upsertUser(db, {
      clerkUserId: d.id,
      email,
      displayName: name,
      avatarUrl: d.image_url ?? null,
    });
  } else if (evt.type === "session.created") {
    const u = await userByClerkId(db, (evt.data as unknown as { user_id: string }).user_id);
    if (u) await audit(db, u.id, "sign_in", { sessionId: evt.data.id });
  } else if (evt.type === "user.deleted") {
    await db
      .update(users)
      .set({
        status: "deleted",
        email: null,
        displayName: null,
        avatarUrl: null,
        bio: null,
        linkUrl: null,
      })
      .where(eq(users.clerkUserId, evt.data.id));
  }
  return true;
}
