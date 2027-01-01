"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";

/**
 * The landing page stays one static page for everyone; these two spots change once Clerk knows
 * the visitor is signed in, so a member who clicks the logo sees the landing with a way back in.
 */
export function HeaderAuthLinks() {
  const { isSignedIn } = useAuth();
  if (isSignedIn)
    return (
      <Link
        href="/home"
        className="rounded-full bg-ink px-5 py-3 text-[17px] font-semibold whitespace-nowrap text-white no-underline hover:bg-ink-2 sm:px-6 sm:py-3.5"
      >
        Go to For You
      </Link>
    );
  return (
    <>
      <Link
        href="/sign-in"
        className="px-3 text-[17px] font-medium whitespace-nowrap text-faint no-underline hover:text-ink"
      >
        Log in
      </Link>
      <Link
        href="/join"
        className="rounded-full bg-ink px-5 py-3 text-[17px] font-semibold whitespace-nowrap text-white no-underline hover:bg-ink-2 sm:px-6 sm:py-3.5"
      >
        Join
      </Link>
    </>
  );
}

export function LandingCta() {
  const { isSignedIn } = useAuth();
  return (
    <Link
      href={isSignedIn ? "/home" : "/join"}
      className="rounded-full bg-ink px-[34px] py-5 text-[18px] font-semibold text-white no-underline hover:bg-ink-2"
    >
      {isSignedIn ? "Go to your maps" : "Join Graticule for free"}
    </Link>
  );
}
