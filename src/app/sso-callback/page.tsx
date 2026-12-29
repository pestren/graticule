"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { Suspense } from "react";

/** Google sends people back here; Clerk finishes the session, then /home decides (For You or the invite step). */
export default function SSOCallback() {
  const router = useRouter();
  const go = (url: string) =>
    url.startsWith("http") ? (window.location.href = url) : router.replace(url);
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper text-muted">
      <p>Signing you in…</p>
      <Suspense>
        <HandleSSOCallback
          navigateToApp={({ decorateUrl }) => go(decorateUrl("/home"))}
          navigateToSignIn={() => router.replace("/sign-in")}
          navigateToSignUp={() => router.replace("/join")}
        />
      </Suspense>
    </main>
  );
}
