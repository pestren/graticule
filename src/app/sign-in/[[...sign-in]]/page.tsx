import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { PublicHeader } from "@/components/site/Header";

export const metadata = { title: "Log in" };

export default function SignInPage() {
  return (
    <>
      <PublicHeader />
      <main className="flex flex-1 items-start justify-center px-6 pt-10 pb-20">
        <Suspense fallback={<div className="h-[480px] w-[400px]" />}>
          <SignIn forceRedirectUrl="/home" />
        </Suspense>
      </main>
    </>
  );
}
