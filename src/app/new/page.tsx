import { Suspense } from "react";
import { getDb } from "@/db";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { dailyPostLimit } from "@/lib/karma";
import { isMapType } from "@/lib/map-types";
import { myCollections } from "@/lib/maps";
import { postsToday } from "@/lib/posting";
import { maxImageBytes } from "@/lib/storage";
import { requireMember } from "@/lib/viewer";
import { NewMap } from "./NewMap";

export const metadata = { title: "New map" };

async function Body() {
  const me = await requireMember();
  const db = getDb();
  const limit = dailyPostLimit(me);
  const today = limit === null ? 0 : await postsToday(db, me.id);
  const blocked =
    limit === 0
      ? `Not enough karma to post yet. Posting opens at 100 (you have ${me.karma}).`
      : limit !== null && today >= limit
        ? `You've posted ${today} today. Back tomorrow.`
        : null;
  const cols = await myCollections(db, me.id);
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="mx-auto w-full w-full max-w-[1040px] px-6 pt-2 pb-16">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <h1 className="text-[30px] font-bold tracking-[-0.02em]">New map</h1>
          {limit !== null && limit > 0 && (
            <span className="text-sm text-faint">
              {today} of {limit} today
            </span>
          )}
        </div>
        <NewMap
          blocked={blocked}
          maxBytes={maxImageBytes()}
          defaultType={me.interests.find(isMapType) ?? "historic"}
          collections={cols.map((c) => ({
            id: c.id,
            name: c.name,
            visibility: c.visibility,
            isProfile: c.isProfile,
          }))}
        />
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
