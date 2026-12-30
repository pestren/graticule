import { Suspense } from "react";
import { PublicHeader } from "@/components/site/Header";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

async function SiteHeader() {
  const v = await getViewer();
  const member = !!v && v.onboardingStep >= STEP.done && v.status === "active";
  return member ? <MemberHeader me={v} /> : <PublicHeader />;
}

/**
 * The app's pages share one header. It lives here, in a layout, so moving between For You,
 * Following, Explore and the rest keeps it on screen: only the page below loads, showing its own
 * skeleton, and pages seen in the last 30 seconds come straight from the browser's cache
 * (staleTimes in next.config.ts).
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <Suspense fallback={<div className="h-[94px]" aria-hidden="true" />}>
        <SiteHeader />
      </Suspense>
      {children}
    </ToastProvider>
  );
}
