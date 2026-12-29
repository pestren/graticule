import { Suspense } from "react";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { requireMember } from "@/lib/viewer";
import { NewCollection } from "./NewCollection";

export const metadata = { title: "New collection" };

async function Body() {
  const me = await requireMember();
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="mx-auto w-full w-full max-w-[520px] px-6 pt-4 pb-16">
        <h1 className="mb-6 text-[30px] font-bold tracking-[-0.02em]">New collection</h1>
        <NewCollection />
      </main>
    </ToastProvider>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
