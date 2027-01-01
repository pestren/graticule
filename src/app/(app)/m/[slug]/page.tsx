import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { getDb } from "@/db";
import { MapActions } from "@/components/map/MapActions";
import { MapGrid } from "@/components/site/MapGrid";
import { Avatar } from "@/components/ui";
import { levelLabel } from "@/lib/karma";
import { MAP_TYPE_LABELS, type MapType } from "@/lib/map-types";
import { isTopic, topicLabel } from "@/lib/topics";
import {
  getMap,
  isLiked,
  LICENSE_LABELS,
  linkify,
  listComments,
  myCollections,
  savedBy,
  similarMaps,
} from "@/lib/maps";
import { mediaUrl } from "@/lib/media";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";
import { myCommentVotes } from "@/lib/votes";
import { SavedByLine } from "./SavedByLine";
import { Comments } from "./CommentForm";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://graticule.pestren.com";

/** Public facts for the share card (title, image). Cached: only ready maps, nothing private. */
async function shareInfo(slug: string) {
  "use cache";
  cacheLife("minutes");
  const m = await getMap(getDb(), slug, null);
  if (!m) return null;
  return { title: m.map.title, type: m.map.type };
}

export async function generateMetadata({ params }: PageProps<"/m/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const info = await shareInfo(slug);
  if (!info) return { title: "Map not found" };
  const title = `${info.title} on Graticule`;
  const image = `${SITE}/api/og/${slug}`;
  return {
    title: info.title,
    description: `A ${MAP_TYPE_LABELS[info.type as MapType] ?? ""} map on Graticule.`,
    openGraph: {
      title,
      siteName: "Graticule",
      type: "article",
      url: `${SITE}/m/${slug}`,
      images: [{ url: image, width: 1200, height: 630, alt: info.title }],
    },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

/** Signed-out view (PRODUCT_RULES): title, a small image, Log in / Join. No source, description or comments. */
function Teaser({ title, imageUrl }: { title: string; imageUrl: string }) {
  return (
    <>
      <main className="mx-auto w-full flex max-w-[520px] flex-col items-center gap-6 px-6 pt-10 pb-20 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={title}
          className="max-h-[260px] w-auto max-w-[320px] rounded-[6px] object-contain shadow-tile blur-[1.5px]"
        />
        <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">{title}</h1>
        <p className="text-muted">
          Join Graticule to see this map, its source and the people who saved it.
        </p>
        <div className="flex w-full max-w-[320px] flex-col gap-3">
          <Link
            href="/join"
            className="rounded-full bg-ink px-6 py-3.5 font-semibold text-white no-underline"
          >
            Join Graticule
          </Link>
          <Link
            href="/sign-in"
            className="rounded-full border border-line px-6 py-3.5 font-semibold no-underline"
          >
            Log in
          </Link>
        </div>
      </main>
    </>
  );
}

const fmt = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function MapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = getDb();
  const viewer = await getViewer();
  const isMember = !!viewer && viewer.onboardingStep >= STEP.done && viewer.status === "active";
  const row = await getMap(db, slug, viewer);
  if (!row) notFound();
  const { map, source, owner, mine } = row;
  const imageUrl = mediaUrl(map.mediaKey);
  if (!isMember) return <Teaser title={map.title} imageUrl={imageUrl} />;

  const [by, cols, liked, comments, similar] = await Promise.all([
    savedBy(db, map.id, viewer.id),
    myCollections(db, viewer.id, map.id),
    isLiked(db, viewer.id, map.id),
    listComments(db, map.id),
    similarMaps(db, map, 12),
  ]);
  const myVotes = await myCommentVotes(
    db,
    viewer.id,
    comments.map((c) => c.id),
  );
  const typeLabel = MAP_TYPE_LABELS[map.type as MapType] ?? map.type;
  const blur = map.aiLabel === "assisted" && viewer.aiPref === "blur";
  const ownerName = owner.handle ?? "someone";

  return (
    <>
      <main className="mx-auto w-full max-w-[1240px] px-4 pb-20 md:px-8">
        {map.status !== "ready" && (
          <p className="mb-4 rounded-2xl bg-pink px-4 py-3 text-sm text-pink-ink">
            {map.status === "in_review"
              ? "In review: a moderator will look at this map within 48 hours. Only you can see it."
              : map.status === "rejected"
                ? `Not posted: ${map.statusReason ?? "it didn't pass our checks"}.`
                : "Still checking this map. Only you can see it."}
          </p>
        )}
        <div className="grid grid-cols-1 gap-10 *:min-w-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)]">
          <figure className="relative self-start overflow-hidden rounded-[6px] bg-paper">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={map.title}
              width={map.width ?? undefined}
              height={map.height ?? undefined}
              className={blur ? "w-full blur-[14px] hover:blur-none focus:blur-none" : "w-full"}
              tabIndex={blur ? 0 : undefined}
            />
            {map.aiLabel === "assisted" && (
              <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold">
                AI-assisted{blur ? " · hover to view" : ""}
              </span>
            )}
          </figure>

          <section className="flex min-w-0 flex-col gap-6 break-words">
            <MapActions
              mapId={map.id}
              slug={map.slug}
              title={map.title}
              imageUrl={imageUrl}
              liked={liked}
              likeCount={map.likeCount}
              collections={cols.map((c) => ({
                id: c.id,
                name: c.name,
                visibility: c.visibility,
                isProfile: c.isProfile,
                has: !!c.has,
              }))}
              mine={mine}
            />
            <div>
              <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold tracking-[0.08em] uppercase">
                <Link href={`/explore?type=${map.type}`} className="text-crimson no-underline">
                  {typeLabel}
                </Link>
                {map.topics.filter(isTopic).map((t) => (
                  <Link
                    key={t}
                    href={`/explore?topic=${t}`}
                    className="text-muted no-underline hover:text-ink"
                  >
                    · {topicLabel(t)}
                  </Link>
                ))}
              </p>
              <h1 className="mt-1 text-[32px] leading-tight font-bold tracking-[-0.02em]">
                {map.title}
              </h1>
              {map.description && (
                <p className="mt-3 text-[17px] leading-relaxed whitespace-pre-line text-ink-2">
                  {linkify(map.description).map((p, i) =>
                    p.href ? (
                      <a
                        key={i}
                        href={p.href}
                        rel="nofollow ugc noopener"
                        target="_blank"
                        className="underline"
                      >
                        {p.text}
                      </a>
                    ) : (
                      <span key={i}>{p.text}</span>
                    ),
                  )}
                </p>
              )}
            </div>

            <div className="rounded-[20px] border border-line p-5" aria-labelledby="src-h">
              <h2 id="src-h" className="text-sm font-semibold text-faint">
                Source
              </h2>
              {source ? (
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
                  <dt className="text-faint">Origin</dt>
                  <dd>
                    {source.origin === "found" ? "Found it · not my work" : "Made by the poster"}
                  </dd>
                  {source.maker && (
                    <>
                      <dt className="text-faint">Creator</dt>
                      <dd>{source.maker}</dd>
                    </>
                  )}
                  <dt className="text-faint">Licence</dt>
                  <dd>{LICENSE_LABELS[source.license] ?? source.license}</dd>
                  {source.sourceUrl && (
                    <>
                      <dt className="text-faint">Link</dt>
                      <dd className="truncate">
                        <a
                          href={source.sourceUrl}
                          rel="nofollow ugc noopener"
                          target="_blank"
                          className="underline"
                        >
                          {source.sourceUrl.replace(/^https?:\/\//, "").slice(0, 60)}
                        </a>
                      </dd>
                    </>
                  )}
                  {source.dataUsed && (
                    <>
                      <dt className="text-faint">Data used</dt>
                      <dd>{source.dataUsed}</dd>
                    </>
                  )}
                </dl>
              ) : (
                <p className="mt-2 text-sm text-muted">No source yet.</p>
              )}
              <p className="mt-3 border-t border-line pt-3 text-xs text-faint" data-testid="rights">
                {rightsLine(source, ownerName)}{" "}
                <Link href="/legal/terms" target="_blank" rel="noopener" className="underline">
                  Terms
                </Link>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Avatar name={ownerName} src={owner.avatarUrl ?? undefined} />
              <div className="text-[15px]">
                <span className="text-faint">Posted by </span>
                <Link href={`/u/${ownerName}`} className="font-semibold">
                  @{ownerName}
                </Link>
                {owner.showLevel && (
                  <span className="text-faint"> · {levelLabel(owner.level)}</span>
                )}
                <div className="text-sm text-faint">{fmt(map.createdAt)}</div>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-faint">Saved by</h2>
              <SavedByLine mapId={map.id} others={by.people} me={by.me} />
              {by.collections.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {by.collections.map((c) => (
                    <li key={c.slug} className="text-[15px]">
                      <Link href={`/c/${c.slug}`} className="font-medium">
                        {c.name}
                      </Link>{" "}
                      <span className="text-faint">
                        {c.count} maps · @{c.handle}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Comments
              mapId={map.id}
              slug={map.slug}
              initial={comments.map((c) => ({
                id: c.id,
                body: c.body,
                handle: c.handle,
                avatarUrl: c.avatarUrl,
                score: c.score,
                voted: myVotes.has(c.id),
                mine: c.authorId === viewer.id,
              }))}
              me={{ handle: viewer.handle, avatarUrl: viewer.avatarUrl }}
            />
          </section>
        </div>

        <section id="similar" className="mt-16 scroll-mt-6">
          <h2 className="mb-5 text-2xl font-bold">Similar maps</h2>
          <MapGrid
            maps={viewer.aiPref === "hide" ? similar.filter((m) => !m.aiAssisted) : similar}
            blurAi={viewer.aiPref === "blur"}
          />
        </section>
      </main>
    </>
  );
}

export default function Page(props: PageProps<"/m/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading map" />}>
      <MapPage params={props.params} />
    </Suspense>
  );
}

/** Under Source: who holds the rights, and that copying, AI look-alikes, printing and selling need the licence or permission (TERMS 4a). */
function rightsLine(
  source: { origin: string; license: string; maker: string | null } | null,
  poster: string,
) {
  if (source?.license === "public_domain")
    return "Public domain: free to reuse. Please credit the source.";
  const holder =
    source?.origin === "found" ? (source.maker ?? "the original creator") : `@${poster}`;
  const open =
    source?.license === "cc_by"
      ? "CC BY: reuse is allowed with credit."
      : source?.license === "cc_by_nc"
        ? "CC BY-NC: non-commercial reuse with credit only; no selling or prints for sale."
        : "Don't copy, repost, feed to AI, print or sell it without their permission.";
  return `© ${holder}. ${open}`;
}
