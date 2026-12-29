import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { PublicHeader } from "@/components/site/Header";

export const metadata = { title: "Join" };

/** Sign-up step 1 (storyboard 08). Steps 2-5 (invite, username, interests, AI setting) come after, in /onboarding. */
export default function JoinPage() {
  return (
    <>
      <PublicHeader />
      <main className="flex flex-1 flex-col items-center gap-4 px-6 pt-10 pb-20">
        <p className="text-sm text-muted">
          Graticule is invite-only. You&apos;ll enter your invite code next.
        </p>
        <Suspense fallback={<div className="h-[480px] w-[400px]" />}>
          <SignUp forceRedirectUrl="/onboarding" />
        </Suspense>
        <p className="max-w-[400px] text-center text-xs text-faint">
          By joining you agree to the{" "}
          <Link href="/legal/terms" className="underline">
            Terms
          </Link>
          ,{" "}
          <Link href="/legal/privacy" className="underline">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/legal/guidelines" className="underline">
            Community Guidelines
          </Link>
          .
        </p>
      </main>
    </>
  );
}
