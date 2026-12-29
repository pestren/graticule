import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { UserError } from "./maps";
import { enforce, RateLimitedError } from "./rate-limit";
import { FetchRefused } from "./safe-fetch";
import { STEP, type User } from "./users";
import { getViewer } from "./viewer";

/** For JSON API routes: the signed-in member, or a ready error response. */
export async function apiMember(): Promise<User | NextResponse> {
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  if (v.onboardingStep < STEP.done || v.status !== "active")
    return NextResponse.json({ error: "Finish joining first." }, { status: 403 });
  return v;
}

/** Turns known errors into 4xx JSON with a readable message; anything else is a 500. */
export async function handle(fn: () => Promise<unknown>) {
  try {
    const out = await fn();
    return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
  } catch (e) {
    if (e instanceof RateLimitedError)
      return NextResponse.json({ error: e.message }, { status: 429 });
    if (e instanceof UserError || e instanceof FetchRefused)
      return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export { getDb, enforce };
