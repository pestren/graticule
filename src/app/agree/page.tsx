import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthSplit } from "@/components/auth/AuthSplit";
import { acceptedCurrentTerms } from "@/lib/terms";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";
import { AgreeForm } from "./AgreeForm";

export const metadata = { title: "Updated terms" };

/** Shown once to members who joined before the Terms last changed (lib/terms.ts TERMS_VERSION). */
async function Agree() {
  const v = await getViewer();
  if (!v) redirect("/sign-in");
  if (v.onboardingStep < STEP.done) redirect("/onboarding");
  if (await acceptedCurrentTerms(v.id)) redirect("/home");
  return (
    <AuthSplit>
      <section className="w-full max-w-[420px] rounded-[22px] border border-line bg-white p-7">
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">We&apos;ve updated our terms</h1>
        <p className="mt-3 mb-4 text-[15px] text-muted">
          Please read them and agree to keep using Graticule. In short:
        </p>
        <ul className="mb-6 list-disc space-y-1.5 pl-5 text-[15px] text-ink-2">
          <li>Graticule is for people 18 and older.</li>
          <li>AI-made maps are welcome with the AI label.</li>
          <li>
            Other members&apos; maps are theirs: save and share links, but don&apos;t copy, feed to
            AI, print or sell them without permission.
          </li>
          <li>You can delete your account any time in Settings.</li>
        </ul>
        <AgreeForm />
      </section>
    </AuthSplit>
  );
}

export default function AgreePage() {
  return (
    <Suspense
      fallback={
        <AuthSplit>
          <div className="h-[420px] w-full max-w-[420px] rounded-[22px] bg-paper-2" />
        </AuthSplit>
      }
    >
      <Agree />
    </Suspense>
  );
}
