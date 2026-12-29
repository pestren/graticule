import { Suspense } from "react";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { requireMember } from "@/lib/viewer";
import { SettingsNav } from "./SettingsNav";

async function Header() {
  const me = await requireMember();
  return <MemberHeader me={me} />;
}

/** Settings (screen 04): Profile, Account, Feed & AI maps, Invites. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <Suspense fallback={<div className="h-[94px]" />}>
        <Header />
      </Suspense>
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-6 pt-6 pb-16 md:flex-row md:gap-10">
        <SettingsNav />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </ToastProvider>
  );
}
