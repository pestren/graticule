import { Suspense } from "react";
import { requireMember } from "@/lib/viewer";
import { SettingsNav } from "./SettingsNav";

/** Settings are for members only: this sends anyone else to log in. */
async function MembersOnly() {
  await requireMember();
  return null;
}

/** Settings (screen 04): Profile, Account, Feed & AI maps, Invites. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <MembersOnly />
      </Suspense>
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-6 pt-6 pb-16 md:flex-row md:gap-10">
        <SettingsNav />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </>
  );
}
