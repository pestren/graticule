import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthSplit } from "@/components/auth/AuthSplit";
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
      return (
        <AuthSplit step={2}>
          <InviteStep initial={(await cookies()).get("g_invite")?.value ?? ""} />
        </AuthSplit>
      );
    case STEP.username: {
      const guess = (v.email?.split("@")[0].split("+")[0] ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, "")
        .replace(/^[^a-z]+/, "")
        .slice(0, 14);
      return (
        <AuthSplit step={3}>
          <UsernameStep initial={guess} />
        </AuthSplit>
      );
    }
    case STEP.interests:
      return (
        <AuthSplit step={4}>
          <InterestsStep />
        </AuthSplit>
      );
    case STEP.ai:
      return (
        <AuthSplit step={5}>
          <AiStep />
        </AuthSplit>
      );
    default:
      redirect("/home");
  }
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <AuthSplit>
          <div className="h-[420px] w-full max-w-[420px] rounded-[22px] bg-paper-2" />
        </AuthSplit>
      }
    >
      <CurrentStep />
    </Suspense>
  );
}
