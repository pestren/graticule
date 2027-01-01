import Link from "next/link";
import { Suspense } from "react";
import { AuthSplit } from "./AuthSplit";
import { AuthMethods } from "./AuthMethods";

/** Storyboard 08, step 1: Google or an email code, on the split layout. */
export function AuthCard({ mode }: { mode: "join" | "sign-in" }) {
  const join = mode === "join";
  return (
    <AuthSplit>
      <section className="w-full max-w-[400px] text-center">
        {join && (
          <ol className="mb-10 flex justify-center gap-1.5" aria-label="Step 1 of 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <li
                key={n}
                className={n === 1 ? "h-1 w-6 rounded-full bg-ink" : "h-1 w-6 rounded-full bg-line"}
              />
            ))}
          </ol>
        )}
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
      <p className="mt-8 max-w-[400px] text-center text-xs text-faint">
        Graticule is for people 18 and older. By continuing you agree to the{" "}
        <Link href="/legal/terms" target="_blank" rel="noopener" className="underline">
          Terms
        </Link>
        ,{" "}
        <Link href="/legal/privacy" target="_blank" rel="noopener" className="underline">
          Privacy Policy
        </Link>{" "}
        and{" "}
        <Link href="/legal/guidelines" target="_blank" rel="noopener" className="underline">
          Community Guidelines
        </Link>
        . No invite yet?{" "}
        <Link href="/explore" className="underline">
          Browse maps
        </Link>
        .
      </p>
    </AuthSplit>
  );
}
