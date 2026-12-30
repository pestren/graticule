import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader, SearchBox } from "@/components/site/Header";
import { MapGrid } from "@/components/site/MapGrid";
import { cx } from "@/components/ui";
import { getDb } from "@/db";
import { hit } from "@/lib/rate-limit";
import { countSearch, searchMaps, trendingSearches } from "@/lib/explore";
import { MAP_TYPES, MAP_TYPE_LABELS, isMapType } from "@/lib/map-types";
import { requireMember } from "@/lib/viewer";

export const metadata = { title: "Search" };

type Props = { searchParams: Promise<{ q?: string; type?: string; page?: string }> };

/** Search results (members only; proxy sends visitors to sign in). */
export default function SearchPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<AppHeader search={<SearchBox />} />}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}

async function Results({ searchParams }: Props) {
  const viewer = await requireMember();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const type = sp.type && isMapType(sp.type) ? sp.type : undefined;
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);
  const db = getDb();
  if (q.trim() && !(await hit(db, "search", viewer.id)).allowed)
    return (
      <main className="px-6 py-10 md:px-8">
        <p className="text-muted">
          You&apos;re searching very fast. Please wait a minute and try again.
        </p>
      </main>
    );
  if (q.trim() && page === 0) await countSearch(db, q, viewer.id).catch(() => {});
  const [res, trending] = await Promise.all([
    searchMaps(db, { q, type, page }),
    trendingSearches(db, 8),
  ]);
  const items = viewer.aiPref === "hide" ? res.items.filter((m) => !m.aiAssisted) : res.items;
  const link = (p: { type?: string; page?: number }) => {
    const u = new URLSearchParams({ q });
    if (p.type) u.set("type", p.type);
    if (p.page) u.set("page", String(p.page));
    return `/search?${u}`;
  };

  return (
    <>
      <AppHeader search={<SearchBox defaultValue={q} />} actions={<UserButton />} />
      <main className="px-6 pb-16 md:px-10">
        <h1 className="pt-2 text-[28px] font-semibold tracking-[-0.01em]">
          {q.trim() ? <>Maps for ‘{q.trim()}’</> : "Search maps"}
        </h1>
        {q.trim() && (
          <nav
            aria-label="Filter by type"
            className="-mx-6 flex gap-1.5 overflow-x-auto px-6 pt-4 md:-mx-10 md:px-10"
          >
            {[undefined, ...MAP_TYPES].map((t) => (
              <Link
                key={t ?? "all"}
                href={link({ type: t })}
                aria-current={t === type ? "page" : undefined}
                className={cx(
                  "flex-none rounded-full px-5 py-3 text-[16px] font-medium whitespace-nowrap no-underline",
                  t === type ? "bg-paper-2 text-ink" : "text-muted hover:bg-paper",
                )}
              >
                {t ? MAP_TYPE_LABELS[t] : "All types"}
              </Link>
            ))}
          </nav>
        )}
        <div className="pt-8">
          {items.length > 0 ? (
            <>
              <MapGrid maps={items} blurAi={viewer.aiPref === "blur"} />
              <div className="flex justify-center gap-3 pt-4">
                {page > 0 && (
                  <Link
                    href={link({ type, page: page - 1 })}
                    className="rounded-full border border-line px-5 py-3 font-semibold text-ink no-underline"
                  >
                    Previous
                  </Link>
                )}
                {res.more && (
                  <Link
                    href={link({ type, page: page + 1 })}
                    className="rounded-full border border-line px-5 py-3 font-semibold text-ink no-underline"
                  >
                    More results
                  </Link>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-[22px] bg-paper p-10 text-center">
              <p className="text-[18px] font-semibold">
                {q.trim()
                  ? `No maps match ‘${q.trim()}’${type ? ` in ${MAP_TYPE_LABELS[type]}` : ""}.`
                  : "Type a place, year, maker or kind of map."}
              </p>
              <p className="mt-2 text-muted">Try one of these:</p>
              <ul className="mt-4 flex flex-wrap justify-center gap-2.5">
                {trending.map((t) => (
                  <li key={t}>
                    <Link
                      href={`/search?q=${encodeURIComponent(t)}`}
                      className="block rounded-full border border-line bg-white px-5 py-3 text-ink no-underline hover:border-ink"
                    >
                      ‘{t}’
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
