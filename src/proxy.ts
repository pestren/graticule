/**
 * Next 16 "proxy" (was middleware). Runs before every matched request.
 * Public pages stay open; everything else needs a signed-in session.
 * API routes answer 401 JSON instead of redirecting, so scripts and fetches get a clear error.
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublic = createRouteMatcher([
  "/",
  "/explore", // signed out: first 20 maps only (PRODUCT_RULES "Signed-out visitors")
  "/m/(.*)", // signed out: title + small image + Log in prompt only, so share previews work
  "/sign-in(.*)",
  "/join(.*)",
  "/sso-callback", // Google returns here
  "/legal/(.*)",
  "/api/webhooks/(.*)", // verified by signature instead
  "/api/og/(.*)", // share card images for ready maps
  "/api/health",
  "/api/media/(.*)", // processed public images only; originals are never served
  "/api/cron/(.*)", // checked against CRON_SECRET
  "/dev/(.*)", // dev previews; each page 404s in production
]);

export default clerkMiddleware(
  async (auth, req) => {
    // an invite link (/join?invite=CODE) remembers the code so step 2 is pre-filled after sign-up
    const invite = req.nextUrl.pathname === "/join" ? req.nextUrl.searchParams.get("invite") : null;
    if (invite && /^[A-Za-z0-9-]{12,20}$/.test(invite)) {
      const res = NextResponse.next();
      res.cookies.set("g_invite", invite.toUpperCase(), {
        httpOnly: true,
        sameSite: "lax",
        secure: req.nextUrl.protocol === "https:",
        maxAge: 3600,
        path: "/",
      });
      return res;
    }
    // the landing page is for visitors; members go straight to For You
    if (req.nextUrl.pathname === "/") {
      const { userId } = await auth();
      if (userId) return NextResponse.redirect(new URL("/home", req.url));
      return;
    }
    if (isPublic(req)) return;
    const { userId, redirectToSignIn } = await auth();
    if (userId) return;
    if (req.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "sign_in_required" }, { status: 401 });
    }
    return redirectToSignIn({ returnBackUrl: req.url });
  },
  { signInUrl: "/sign-in", signUpUrl: "/join" },
);

export const config = {
  matcher: [
    // everything except Next internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
