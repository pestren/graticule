import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { handleClerkEvent } from "@/lib/users";

/** Clerk → our users table. The signature is checked with CLERK_WEBHOOK_SIGNING_SECRET; replays are ignored. */
export async function POST(req: NextRequest) {
  let evt;
  try {
    evt = await verifyWebhook(req);
  } catch {
    return new Response("invalid signature", { status: 400 });
  }
  const eventId = req.headers.get("svix-id") ?? req.headers.get("webhook-id") ?? "";
  const applied = await handleClerkEvent(
    getDb(),
    eventId,
    evt as Parameters<typeof handleClerkEvent>[2],
  );
  return Response.json({ ok: true, replay: !applied });
}
