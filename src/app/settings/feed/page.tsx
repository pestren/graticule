import { Suspense } from "react";
import { requireMember } from "@/lib/viewer";
import { FeedForm } from "./FeedForm";

export const metadata = { title: "Feed & AI maps" };

async function Body() {
  const me = await requireMember();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[30px] font-bold tracking-[-0.02em]">Feed &amp; AI maps</h1>
      <FeedForm interests={me.interests} aiPref={me.aiPref} />
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
