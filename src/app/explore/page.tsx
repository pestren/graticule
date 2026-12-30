import Link from "next/link";
import { Suspense } from "react";
import { JoinGate, JoinMoreCard } from "@/components/explore/JoinGate";
import { MoreMaps } from "@/components/explore/MoreMaps";
import { PublicHeader } from "@/components/site/Header";
import { MemberHeader } from "@/components/site/MemberHeader";
import { MapGrid } from "@/components/site/MapGrid";
import { cx } from "@/components/ui";
import { getDb } from "@/db";
import {
  GUEST_LIMIT,
  exploreMaps,
  pickedCollections,
  topicShelves,
  trendingSearches,
  type TopicShelf,
} from "@/lib/explore";
import { MAP_TYPES, MAP_TYPE_LABELS, isMapType, type MapType } from "@/lib/map-types";
import { isTopic, topicLabel, type Topic } from "@/lib/topics";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

export const metadata = { title: "Explore maps" };

type Props = { searchParams: Promise<{ type?: string; topic?: string }> };

const H2 = "mb-5 text-[28px] font-semibold tracking-[-0.01em]";

/** Explore (screen 02): type pills, picked collections, topic list, trending searches, every map. */
export default function ExplorePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<PublicHeader active="explore" />}>
      <Explore searchParams={searchParams} />
    </Suspense>
  );
}

async function Explore({ searchParams }: Props) {
  const { type: raw, topic: rawTopic } = await searchParams;
  const type: MapType | undefined = raw && isMapType(raw) ? raw : undefined;
  const topic: Topic | undefined = !type && rawTopic && isTopic(rawTopic) ? rawTopic : undefined;
  const filtered = !!(type || topic);
  const viewer = await getViewer();
  const member = !!viewer && viewer.onboardingStep >= STEP.done && viewer.status === "active";
  const db = getDb();
  const [page, cols, shelves, trending] = await Promise.all([
    exploreMaps(db, { type, topic, limit: member ? undefined : GUEST_LIMIT }),
    filtered ? Promise.resolve([]) : pickedCollections(db),
    filtered ? Promise.resolve({ top: [], more: [] }) : topicShelves(db),
    filtered ? Promise.resolve([]) : trendingSearches(db),
  ]);
  const heading = type
    ? `${MAP_TYPE_LABELS[type]} maps`
    : topic
      ? topicLabel(topic)
      : "Explore maps";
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
            aria-current={t === type && !topic ? "page" : undefined}
            className={cx(
              "flex-none rounded-full px-5 py-3 text-[16px] font-medium whitespace-nowrap no-underline",
              t === type && !topic ? "bg-paper-2 text-ink" : "text-muted hover:bg-paper",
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

      {shelves.top.length > 0 && (
        <section className="pt-12" aria-labelledby="topics">
          <h2 id="topics" className={H2}>
            Topics
          </h2>
          {member ? (
            <TopicLists top={shelves.top} more={shelves.more} />
          ) : (
            <JoinGate>
              <TopicLists top={shelves.top} more={shelves.more} />
            </JoinGate>
          )}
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

      <section className="pt-12" id="all-maps">
        <h2 className={H2}>{heading}</h2>
        {maps.length === 0 ? (
          <p className="rounded-[22px] bg-paper p-10 text-center text-muted">
            No {type ? `${MAP_TYPE_LABELS[type].toLowerCase()} ` : ""}maps
            {topic ? ` about ${topicLabel(topic).toLowerCase()}` : ""} yet.{" "}
            {filtered && (
              <Link href="/explore" className="font-semibold text-ink">
                See all maps
              </Link>
            )}
          </p>
        ) : member ? (
          <MoreMaps
            key={type ?? topic ?? "all"}
            initial={maps}
            next={page.next}
            type={type ?? null}
            topic={topic ?? null}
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
      {member ? <MemberHeader me={viewer!} active="explore" /> : <PublicHeader active="explore" />}
      {body}
    </>
  );
}

function TopicLists({ top, more }: { top: TopicShelf[]; more: TopicShelf[] }) {
  return (
    <>
      <TopicList shelves={top} />
      {more.length > 0 && (
        <>
          <h3 className="mt-10 mb-4 text-[20px] font-semibold text-muted">More to explore</h3>
          <TopicList shelves={more} />
        </>
      )}
    </>
  );
}

/** Big topic words, each followed by a strip of its newest maps (the "ins and outs" layout). */
function TopicList({ shelves }: { shelves: TopicShelf[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {shelves.map((s) => (
        <li key={`${s.kind}-${s.slug}`} className="flex min-w-0 items-center gap-2 md:gap-3">
          <Link
            href={s.href}
            className="flex-none text-[26px] leading-[1.05] font-black tracking-[-0.03em] text-ink uppercase no-underline hover:underline sm:text-[34px] md:text-[42px]"
          >
            {s.label}
            <sup className="ml-1 align-super text-[12px] font-semibold tracking-normal text-faint md:text-[13px]">
              {s.count}
            </sup>
          </Link>
          <span className="flex min-w-0 gap-1 overflow-hidden md:gap-1.5">
            {s.maps.map((m) => (
              <Link key={m.slug} href={`/m/${m.slug}`} title={m.title} className="flex-none">
                {/* eslint-disable-next-line @next/next/no-img-element -- already-resized media */}
                <img
                  src={m.imageUrl}
                  alt={m.title}
                  loading="lazy"
                  className="size-9 rounded-[6px] bg-paper-2 object-cover sm:size-11 md:size-12"
                />
              </Link>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
