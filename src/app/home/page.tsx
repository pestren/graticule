import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db";
import { MapGrid } from "@/components/site/MapGrid";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { MAP_TYPE_LABELS, type MapType } from "@/lib/map-types";
import { forYou, reportedMapIds, savesCount } from "@/lib/social";
import { requireMember } from "@/lib/viewer";

export const metadata = { title: "For You" };

const GOAL = 5;

/** For You (screen 09): picked types first, then popular this week; a "Save 5 maps" card until it fills. */
async function Feed() {
  const me = await requireMember();
  const db = getDb();
  const [items, saved, reported] = await Promise.all([
    forYou(db, me),
    savesCount(db, me.id),
    reportedMapIds(db, me.id),
  ]);
  const shown = items.filter(
    (m) => !reported.has(m.id ?? "") && !(me.aiPref === "hide" && m.aiAssisted),
  );
  return (
    <ToastProvider>
      <MemberHeader me={me} active="for-you" />
      <main className="px-6 pb-10 md:px-8">
        <div className="mb-6 flex flex-wrap items-center gap-2 text-[15px]">
          <span className="text-muted">Based on your picks:</span>
          {me.interests.map((t) => (
            <Link
              key={t}
              href={`/explore?type=${t}`}
              className="rounded-full bg-paper-2 px-4 py-2 font-semibold no-underline"
            >
              {MAP_TYPE_LABELS[t as MapType] ?? t}
            </Link>
          ))}
          <Link href="/settings/feed" className="px-2 font-semibold underline">
            Edit
          </Link>
          <span className="text-faint">· then tuned by what you save</span>
        </div>
        {saved < GOAL && (
          <div
            className="mb-6 flex items-center gap-5 rounded-[20px] bg-paper p-5"
            data-testid="save-goal"
          >
            <div className="text-[28px] font-bold tabular-nums">{saved}</div>
            <div className="flex-1">
              <b>Save maps to shape your feed</b>
              <div className="text-sm text-muted">
                {saved} of {GOAL} saved
              </div>
              <div
                className="mt-2 h-2 rounded-full bg-line"
                role="progressbar"
                aria-valuenow={saved}
                aria-valuemin={0}
                aria-valuemax={GOAL}
                aria-label="Maps saved"
              >
                <div
                  className="h-2 rounded-full bg-ink"
                  style={{ width: `${(saved / GOAL) * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}
        {shown.length ? (
          <MapGrid maps={shown} blurAi={me.aiPref === "blur"} />
        ) : (
          <p className="text-muted">
            You&apos;ve seen everything for now. <Link href="/explore">Explore all maps</Link>.
          </p>
        )}
      </main>
    </ToastProvider>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-faint">Loading maps…</p>}>
      <Feed />
    </Suspense>
  );
}
