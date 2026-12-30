import Link from "next/link";
import { Suspense } from "react";
import { JoinGate, JoinMoreCard } from "@/components/explore/JoinGate";
import { MoreMaps } from "@/components/explore/MoreMaps";
import { PublicHeader } from "@/components/site/Header";
import { MemberHeader } from "@/components/site/MemberHeader";
import { MapGrid } from "@/components/site/MapGrid";
import { getDb } from "@/db";
import { exploreMaps, type TopicShelf } from "@/lib/explore";
import { exploreShared } from "@/lib/explore-cached";
import { MAP_TYPE_LABELS, isMapType, type MapType } from "@/lib/map-types";
import { isTopic, topicLabel, type Topic } from "@/lib/topics";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

export const metadata = { title: "Explore maps" };

type Props = { searchParams: Promise<{ type?: string; topic?: string }> };

const H2 = "mb-5 text-[28px] font-semibold tracking-[-0.01em]";

/** Explore (screen 02): type pills, picked collections, topic list, trending searches, every map. */
export default function ExplorePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<ExploreSkeleton />}>
      <Explore searchParams={searchParams} />
    </Suspense>
  );
}

/** Shown the moment Explore is clicked, until the maps arrive. */
function ExploreSkeleton() {
  return (
    <>
      <PublicHeader active="explore" />
      <main className="w-full px-6 pb-16 md:px-10" aria-busy="true" aria-label="Loading maps">
        <div className="mt-8 mb-5 h-8 w-80 max-w-full animate-pulse rounded-lg bg-paper-2" />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-6">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-paper-2" />
          ))}
        </div>
        <div className="mt-12 mb-5 h-8 w-40 animate-pulse rounded-lg bg-paper-2" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="mb-3 h-14 animate-pulse rounded-lg bg-paper-2" />
        ))}
      </main>
    </>
  );
}

async function Explore({ searchParams }: Props) {
  const { type: raw, topic: rawTopic } = await searchParams;
  const type: MapType | undefined = raw && isMapType(raw) ? raw : undefined;
  const topic: Topic | undefined = !type && rawTopic && isTopic(rawTopic) ? rawTopic : undefined;
  const filtered = !!(type || topic);
  const viewer = await getViewer();
  const member = !!viewer && viewer.onboardingStep >= STEP.done && viewer.status === "active";
  const [shared, memberPage] = await Promise.all([
    exploreShared(type, topic),
    member ? exploreMaps(getDb(), { type, topic }) : null,
  ]);
  const { cols, shelves, trending } = shared;
  const page = memberPage ?? shared.guestPage;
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
      {filtered ? (
        <Link
          href="/explore"
          className="mt-4 inline-block text-[15px] font-semibold text-muted no-underline hover:text-ink"
        >
          ← All topics
        </Link>
      ) : null}

      {cols.length > 0 && (
        <section className="pt-8">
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

/**
 * Big topic words, each followed by a strip of its newest maps (the "ins and outs" layout). A word
 * opens in place like an accordion, one at a time: a line about the topic, its maps as larger
 * cards, and a link to all of them.
 */
function TopicList({ shelves }: { shelves: TopicShelf[] }) {
  return (
    <div className="flex flex-col">
      {shelves.map((s) => (
        <details key={`${s.kind}-${s.slug}`} name="topics" className="group">
          <summary className="flex min-w-0 cursor-pointer list-none items-center gap-2 py-[3px] md:gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex-none text-[26px] leading-[1.05] font-black tracking-[-0.03em] text-ink uppercase sm:text-[34px] md:text-[42px]">
              <span className="decoration-crimson decoration-4 underline-offset-4 group-open:underline group-hover:underline">
                {s.label}
              </span>
              <sup className="ml-1 align-super text-[12px] font-semibold tracking-normal text-faint no-underline md:text-[13px]">
                {s.count}
              </sup>
            </span>
            <span className="flex min-w-0 gap-1 overflow-hidden md:gap-1.5" aria-hidden="true">
              {s.maps.map((m) => (
                // eslint-disable-next-line @next/next/no-img-element -- already-resized media
                <img
                  key={m.slug}
                  src={m.imageUrl}
                  alt=""
                  loading="lazy"
                  className="size-9 flex-none rounded-[6px] bg-paper-2 object-cover sm:size-11 md:size-12"
                />
              ))}
            </span>
          </summary>
          <div className="pt-3 pb-8">
            <p className="max-w-[640px] text-[18px] leading-snug text-ink-2 md:text-[20px]">
              {s.blurb}
            </p>
            <ul className="no-scrollbar -mx-6 mt-4 flex gap-3 overflow-x-auto px-6 md:-mx-10 md:px-10">
              {s.maps.map((m) => (
                <li key={m.slug} className="w-[180px] flex-none md:w-[220px]">
                  <Link href={`/m/${m.slug}`} className="block text-ink no-underline">
                    {/* eslint-disable-next-line @next/next/no-img-element -- already-resized media */}
                    <img
                      src={m.cardUrl}
                      alt={m.title}
                      loading="lazy"
                      className="aspect-[4/5] w-full rounded-[14px] bg-paper-2 object-cover"
                    />
                    <span className="mt-2 line-clamp-2 block text-[15px] leading-snug font-medium">
                      {m.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href={s.href}
              className="mt-4 inline-block text-[16px] font-semibold text-ink no-underline hover:underline"
            >
              See all {s.count} {s.label.toLowerCase()} maps →
            </Link>
          </div>
        </details>
      ))}
    </div>
  );
}
