import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { acceptedCurrentTerms } from "./terms";
import { STEP, type User, promoteListedAdmin, upsertUser, userByClerkId } from "./users";

/** The signed-in person's row, created on first visit. Null when signed out. */
export async function getViewer(): Promise<User | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const db = getDb();
  const existing = await userByClerkId(db, userId);
  if (existing) return promoteListedAdmin(db, existing);
  const cu = await currentUser();
  return upsertUser(db, {
    clerkUserId: userId,
    email: cu?.primaryEmailAddress?.emailAddress ?? null,
    displayName: cu?.fullName ?? null,
    avatarUrl: cu?.imageUrl ?? null,
  });
}

/** For app pages: signed in, active, and finished sign-up. Otherwise sends them where they belong. */
export async function requireMember(): Promise<User> {
  const v = await getViewer();
  if (!v) redirect("/sign-in");
  if (v.status === "suspended" || v.status === "deleted") redirect("/sign-in?blocked=1");
  if (v.onboardingStep < STEP.done) redirect("/onboarding");
  // agreed to the Terms as they are now? If they changed since, ask once (/agree)
  if (!(await acceptedCurrentTerms(v.id))) redirect("/agree");
  return v;
}
