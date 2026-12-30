import { Suspense } from "react";
import { requireMember } from "@/lib/viewer";
import { NewCollection } from "./NewCollection";

export const metadata = { title: "New collection" };

async function Body() {
  await requireMember();
  return (
    <>
      <main className="mx-auto w-full w-full max-w-[520px] px-6 pt-4 pb-16">
        <h1 className="mb-6 text-[30px] font-bold tracking-[-0.02em]">New collection</h1>
        <NewCollection />
      </main>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
