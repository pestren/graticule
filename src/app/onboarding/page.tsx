import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/site/Logo";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";
import { AiStep, InterestsStep, InviteStep, UsernameStep } from "./Steps";

export const metadata = { title: "Join" };

/** Sign-up steps 2–5 (storyboard 08). Whoever left halfway comes back to the step they reached. */
async function CurrentStep() {
  const v = await getViewer();
  if (!v) redirect("/join");
  switch (v.onboardingStep) {
    case STEP.signedIn:
    case STEP.invite:
      return <InviteStep initial={(await cookies()).get("g_invite")?.value ?? ""} />;
    case STEP.username: {
      const guess = (v.email?.split("@")[0].split("+")[0] ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, "")
        .replace(/^[^a-z]+/, "")
        .slice(0, 20);
      return <UsernameStep initial={guess} />;
    }
    case STEP.interests:
      return <InterestsStep />;
    case STEP.ai:
      return <AiStep />;
    default:
      redirect("/home");
  }
}

export default function OnboardingPage() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-paper px-6 pt-10 pb-16">
      <div className="mb-8 flex items-center gap-2.5 text-ink">
        <Logo size={26} />
        <span className="text-lg font-extrabold tracking-[-0.02em]">GRATICULE</span>
      </div>
      <Suspense
        fallback={<div className="h-[420px] w-full max-w-[460px] rounded-[22px] bg-white" />}
      >
        <CurrentStep />
      </Suspense>
    </main>
  );
}
