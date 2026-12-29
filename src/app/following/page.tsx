import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db";
import { FollowButton } from "@/components/site/HeaderMenus";
import { MapGrid } from "@/components/site/MapGrid";
import { MemberHeader } from "@/components/site/MemberHeader";
import { Avatar, ToastProvider } from "@/components/ui";
import { followingFeed, suggestedPeople } from "@/lib/social";
import { requireMember } from "@/lib/viewer";

export const metadata = { title: "Following" };

const ago = (d: Date) => {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};

/** Following (screen 10): what people I follow posted and saved, newest first, plus Suggested. */
async function Feed({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const me = await requireMember();
  const { after } = await searchParams;
  const db = getDb();
  const [feed, suggested] = await Promise.all([
    followingFeed(db, me.id, after),
    suggestedPeople(db, me.id, 6),
  ]);
  return (
    <ToastProvider>
      <MemberHeader me={me} active="following" />
      <main className="mx-auto w-full grid max-w-[1200px] gap-10 px-6 pb-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Activity" className="flex flex-col gap-8">
          {feed.items.length === 0 && (
            <div className="rounded-[20px] bg-paper p-8">
              <h1 className="text-2xl font-bold">Nothing here yet</h1>
              <p className="mt-2 text-muted">
                Follow people to see the maps they post and save. Try someone from Suggested.
              </p>
            </div>
          )}
          {feed.items.map((a) => (
            <article key={a.id} className="flex flex-col gap-3" data-testid="activity">
              <header className="flex items-center gap-3 text-[15px]">
                <Avatar name={a.handle} src={a.avatarUrl ?? undefined} size={40} />
                <p>
                  <Link href={`/u/${a.handle}`} className="font-semibold">
                    @{a.handle}
                  </Link>{" "}
                  <span className="text-faint">· {ago(a.at)}</span>
                  <br />
                  {a.what}{" "}
                  {a.where &&
                    (a.whereHref ? (
                      <Link href={a.whereHref} className="font-semibold">
                        {a.where}
                      </Link>
                    ) : (
                      a.where
                    ))}
                </p>
              </header>
              {a.maps.length > 0 && (
                <MapGrid
                  maps={me.aiPref === "hide" ? a.maps.filter((m) => !m.aiAssisted) : a.maps}
                  blurAi={me.aiPref === "blur"}
                  className="!columns-1 max-w-[420px]"
                />
              )}
            </article>
          ))}
          {feed.next && (
            <Link
              href={`/following?after=${feed.next}`}
              className="self-start rounded-full border border-line px-5 py-3 font-semibold no-underline"
            >
              Older activity
            </Link>
          )}
        </section>
        <aside aria-labelledby="sugg" className="self-start rounded-[20px] border border-line p-5">
          <h2 id="sugg" className="mb-3 font-semibold">
            Suggested
          </h2>
          <ul className="flex flex-col gap-3">
            {suggested.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar name={p.handle ?? "?"} src={p.avatarUrl ?? undefined} size={40} />
                <span className="min-w-0 flex-1 text-sm">
                  <Link href={`/u/${p.handle}`} className="font-semibold">
                    @{p.handle}
                  </Link>
                  <span className="block text-muted">{p.why}</span>
                </span>
                <FollowButton userId={p.id} initial={false} />
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </ToastProvider>
  );
}

export default function FollowingPage(props: PageProps<"/following">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-faint">Loading…</p>}>
      <Feed searchParams={props.searchParams as Promise<{ after?: string }>} />
    </Suspense>
  );
}
