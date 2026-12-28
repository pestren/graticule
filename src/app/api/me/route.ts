import { auth } from "@clerk/nextjs/server";

/** Who am I. The proxy already answers 401 when signed out; this double-checks. */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "sign_in_required" }, { status: 401 });
  return Response.json({ clerkUserId: userId });
}
