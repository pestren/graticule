import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { JoinGate, JoinMoreCard } from "@/components/explore/JoinGate";
import { MoreMaps } from "@/components/explore/MoreMaps";
import { AppHeader, PublicHeader, SearchBox } from "@/components/site/Header";
import { MapGrid } from "@/components/site/MapGrid";
import { cx } from "@/components/ui";
import { getDb } from "@/db";
import { GUEST_LIMIT, exploreMaps, pickedCollections, trendingSearches } from "@/lib/explore";
import { MAP_TYPES, MAP_TYPE_LABELS, isMapType, type MapType } from "@/lib/map-types";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

export const metadata = { title: "Explore maps" };

type Props = { searchParams: Promise<{ type?: string }> };

const H2 = "mb-5 text-[28px] font-semibold tracking-[-0.01em]";

/** Explore (screen 02): type pills, picked collections, trending searches, every map. */
export default function ExplorePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<PublicHeader active="explore" />}>
      <Explore searchParams={searchParams} />
    </Suspense>
  );
}

async function Explore({ searchParams }: Props) {
  const { type: raw } = await searchParams;
  const type: MapType | undefined = raw && isMapType(raw) ? raw : undefined;
  const viewer = await getViewer();
  const member = !!viewer && viewer.onboardingStep >= STEP.done && viewer.status === "active";
  const db = getDb();
  const [page, cols, trending] = await Promise.all([
    exploreMaps(db, { type, limit: member ? undefined : GUEST_LIMIT }),
    type ? Promise.resolve([]) : pickedCollections(db),
    type ? Promise.resolve([]) : trendingSearches(db),
  ]);
  const blurAi = member ? viewer.aiPref === "blur" : true;
  const maps =
    member && viewer.aiPref === "hide" ? page.items.filter((m) => !m.aiAssisted) : page.items;

  const body = (
    <main className="px-6 pb-16 md:px-10">
      <nav
        aria-label="Map types"
        className="-mx-6 flex gap-1.5 overflow-x-auto px-6 pt-2 md:-mx-10 md:px-10"
      >
        {[undefined, ...MAP_TYPES].map((t) => (
          <Link
            key={t ?? "featured"}
            href={t ? `/explore?type=${t}` : "/explore"}
            aria-current={t === type ? "page" : undefined}
            className={cx(
              "flex-none rounded-full px-5 py-3 text-[16px] font-medium whitespace-nowrap no-underline",
              t === type ? "bg-paper-2 text-ink" : "text-muted hover:bg-paper",
            )}
          >
            {t ? MAP_TYPE_LABELS[t] : "Featured"}
          </Link>
        ))}
      </nav>

      {cols.length > 0 && (
        <section className="pt-10">
          <h2 className={H2}>Collections picked by Graticule</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-6">
            {cols.map((c) => (
              <Link
                key={c.slug}
                href={member ? `/c/${c.slug}` : "/join"}
                className="flex flex-col gap-2.5 text-ink no-underline"
              >
                <div className="grid h-[190px] grid-cols-3 gap-[3px] overflow-hidden rounded-[22px] bg-paper-2">
                  {c.covers.map((src) => (
                    // eslint-disable-next-line @next/next/no-img-element -- already-resized media
                    <img
                      key={src}
                      src={src}
                      alt=""
                      loading="lazy"
                      className="h-[190px] w-full object-cover"
                    />
                  ))}
                </div>
                <span className="text-[20px] font-semibold">{c.name}</span>
                <span className="-mt-1.5 text-[15px] text-muted">
                  {c.by} · {c.count} maps
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {trending.length > 0 && (
        <section className="pt-10">
          <h2 className={H2}>Trending searches</h2>
          <ul className="flex flex-wrap gap-2.5">
            {trending.map((t) => (
              <li key={t}>
                <Link
                  href={member ? `/search?q=${encodeURIComponent(t)}` : "/join"}
                  className="block rounded-full border border-line px-5 py-3 text-[16px] whitespace-nowrap text-ink no-underline hover:border-ink"
                >
                  ‘{t}’
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pt-12">
        <h2 className={H2}>{type ? `${MAP_TYPE_LABELS[type]} maps` : "Explore maps"}</h2>
        {maps.length === 0 ? (
          <p className="rounded-[22px] bg-paper p-10 text-center text-muted">
            No {type ? `${MAP_TYPE_LABELS[type].toLowerCase()} ` : ""}maps yet.{" "}
            {type && (
              <Link href="/explore" className="font-semibold text-ink">
                See all maps
              </Link>
            )}
          </p>
        ) : member ? (
          <MoreMaps
            key={type ?? "all"}
            initial={maps}
            next={page.next}
            type={type ?? null}
            blurAi={blurAi}
          />
        ) : (
          <JoinGate>
            <MapGrid maps={maps} blurAi={blurAi} after={page.next ? <JoinMoreCard /> : undefined} />
          </JoinGate>
        )}
      </section>
    </main>
  );

  return (
    <>
      {member ? (
        <AppHeader active="explore" search={<SearchBox />} actions={<UserButton />} />
      ) : (
        <PublicHeader active="explore" />
      )}
      {body}
    </>
  );
}
