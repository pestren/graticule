import Link from "next/link";
import { Suspense } from "react";
import { PublicHeader } from "@/components/site/Header";
import { AuthMethods } from "./AuthMethods";

/** Storyboard 08, step 1: one card, one Google button. */
export function AuthCard({ mode }: { mode: "join" | "sign-in" }) {
  const join = mode === "join";
  return (
    <>
      <PublicHeader />
      <main className="flex flex-1 flex-col items-center px-6 pt-12 pb-20">
        <section className="w-full max-w-[440px] rounded-[22px] border border-line bg-white p-8 text-center shadow-tile">
          <h1 className="text-[28px] font-bold tracking-[-0.02em]">
            {join ? "Join Graticule" : "Log in to Graticule"}
          </h1>
          <p className="mt-2 mb-7 text-[15px] text-muted">
            {join
              ? "Invite-only for now. Anyone can browse."
              : "Welcome back. Pick up where you left off."}
          </p>
          <Suspense fallback={<div className="h-[124px] rounded-[22px] bg-paper-2" />}>
            <AuthMethods />
          </Suspense>
          {join && (
            <p className="mt-4 text-sm text-muted">You&apos;ll enter your invite code next.</p>
          )}
          <p className="mt-6 text-sm text-muted">
            {join ? "Already a member? " : "New here? "}
            <Link href={join ? "/sign-in" : "/join"} className="font-semibold text-ink">
              {join ? "Log in" : "Join with an invite"}
            </Link>
          </p>
        </section>
        <p className="mt-6 max-w-[440px] text-center text-xs text-faint">
          By continuing you agree to the{" "}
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
          . No invite yet?{" "}
          <Link href="/explore" className="underline">
            Browse maps
          </Link>
          .
        </p>
      </main>
    </>
  );
}
