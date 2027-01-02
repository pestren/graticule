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
  mapFacts,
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
  return {
    title: m.map.title,
    type: m.map.type,
    description: m.map.description,
    maker: m.source?.maker ?? null,
    handle: m.owner.handle,
  };
}

export async function generateMetadata({ params }: PageProps<"/m/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const info = await shareInfo(slug);
  if (!info) return { title: "Map not found" };
  const title = `${info.title} on Graticule`;
  const image = `${SITE}/api/og/${slug}`;
  const typeLabel = MAP_TYPE_LABELS[info.type as MapType] ?? "";
  const by = info.maker ?? (info.handle ? `@${info.handle}` : null);
  const description = (
    info.description?.replace(/\s+/g, " ").trim() ||
    `${typeLabel} map${by ? ` by ${by}` : ""} on Graticule.`
  ).slice(0, 160);
  return {
    title: info.title,
    description,
    alternates: { canonical: `${SITE}/m/${slug}` },
    openGraph: {
      title,
      description,
      siteName: "Graticule",
      type: "article",
      url: `${SITE}/m/${slug}`,
      images: [{ url: image, width: 1200, height: 630, alt: info.title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** Signed-out visitors see the whole map page (so it can be found and cited), with this in place of Save / Like. */
function JoinBox() {
  return (
    <div className="rounded-[20px] bg-paper-2 p-5" data-testid="join-box">
      <p className="text-[15px] text-ink-2">
        Join Graticule to save this map to a collection, like it and comment.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link
          href="/join"
          className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white no-underline"
        >
          Join Graticule
        </Link>
        <Link
          href="/sign-in"
          className="rounded-full border border-line bg-white px-5 py-2.5 font-semibold no-underline"
        >
          Log in
        </Link>
      </div>
    </div>
  );
}

/** Visitors see similar maps only as a blurred strip behind a Join card: no titles, no links. */
function SimilarLocked({ images }: { images: string[] }) {
  return (
    <div className="relative overflow-hidden rounded-[20px]" data-testid="similar-locked">
      <div
        aria-hidden="true"
        className="pointer-events-none grid grid-cols-2 gap-4 blur-[10px] select-none sm:grid-cols-4"
      >
        {images.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={src} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-white/40 p-4">
        <div className="max-w-[360px] rounded-[20px] bg-white p-6 text-center shadow-tile">
          <p className="text-lg font-bold">See similar maps</p>
          <p className="mt-1 text-[15px] text-muted">
            Join Graticule to see maps like this one, save them and follow their makers.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              href="/join"
              className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white no-underline"
            >
              Join Graticule
            </Link>
            <Link
              href="/sign-in"
              className="rounded-full border border-line px-5 py-2.5 font-semibold no-underline"
            >
              Log in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/** schema.org data for search engines and AI answers: the image, who made it, when and where. */
function mapJsonLd(p: {
  slug: string;
  title: string;
  description: string | null;
  imageUrl: string;
  width: number | null;
  height: number | null;
  createdAt: Date;
  poster: string;
  source: { maker: string | null; license: string; sourceUrl: string | null } | null;
  typeLabel: string;
  topics: string[];
  year: string | null;
  place: { west: number; south: number; east: number; north: number } | null;
  ai: boolean;
}) {
  const license =
    p.source?.license === "public_domain"
      ? "https://creativecommons.org/publicdomain/mark/1.0/"
      : p.source?.license === "cc_by"
        ? "https://creativecommons.org/licenses/by/4.0/"
        : p.source?.license === "cc_by_nc"
          ? "https://creativecommons.org/licenses/by-nc/4.0/"
          : undefined;
  const url = `${SITE}/m/${p.slug}`;
  const image = p.imageUrl.startsWith("http") ? p.imageUrl : `${SITE}${p.imageUrl}`;
  return {
    "@context": "https://schema.org",
    "@type": "Map",
    "@id": url,
    url,
    name: p.title,
    description: p.description ?? `${p.typeLabel} map on Graticule.`,
    image: {
      "@type": "ImageObject",
      contentUrl: image,
      width: p.width ?? undefined,
      height: p.height ?? undefined,
      creditText: p.source?.maker ?? `@${p.poster}`,
      creator: { "@type": "Person", name: p.source?.maker ?? `@${p.poster}` },
      copyrightNotice: p.source?.maker ?? `@${p.poster}`,
      license,
      acquireLicensePage: `${SITE}/legal/terms`,
    },
    creator: { "@type": "Person", name: p.source?.maker ?? `@${p.poster}` },
    author: { "@type": "Person", name: `@${p.poster}`, url: `${SITE}/u/${p.poster}` },
    datePublished: p.createdAt.toISOString(),
    temporalCoverage: p.year ?? undefined,
    genre: p.typeLabel,
    keywords: [p.typeLabel, ...p.topics].join(", "),
    isBasedOn: p.source?.sourceUrl ?? undefined,
    license,
    spatialCoverage: p.place
      ? {
          "@type": "Place",
          geo: {
            "@type": "GeoShape",
            box: `${p.place.south} ${p.place.west} ${p.place.north} ${p.place.east}`,
          },
        }
      : undefined,
    ...(p.ai
      ? {
          digitalSourceType:
            "https://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia",
        }
      : {}),
    isPartOf: { "@type": "WebSite", name: "Graticule", url: SITE },
  };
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
  const me = isMember ? viewer : null;

  const [by, cols, liked, comments, similar, facts] = await Promise.all([
    me ? savedBy(db, map.id, me.id) : null,
    me ? myCollections(db, me.id, map.id) : [],
    me ? isLiked(db, me.id, map.id) : false,
    me ? listComments(db, map.id) : [],
    similarMaps(db, map, 12),
    mapFacts(db, map.id),
  ]);
  const myVotes = me
    ? await myCommentVotes(
        db,
        me.id,
        comments.map((c) => c.id),
      )
    : new Set<string>();
  const typeLabel = MAP_TYPE_LABELS[map.type as MapType] ?? map.type;
  // visitors get the default AI setting (blur); members their own
  const aiPref = me?.aiPref ?? "blur";
  const blur = map.aiLabel === "assisted" && aiPref === "blur";
  const ownerName = owner.handle ?? "someone";
  const topics = map.topics.filter(isTopic);
  const jsonLd = mapJsonLd({
    slug: map.slug,
    title: map.title,
    description: map.description,
    imageUrl,
    width: map.width,
    height: map.height,
    createdAt: map.createdAt,
    poster: ownerName,
    source,
    typeLabel,
    topics: topics.map(topicLabel),
    year: facts.year,
    place: facts.place,
    ai: map.aiLabel !== "none",
  });

  return (
    <>
      <main className="mx-auto w-full max-w-[1240px] px-4 pb-20 md:px-8">
        {map.status === "ready" && (
          <script
            type="application/ld+json"
            // JSON.stringify output with "<" escaped, so a title can't close the script tag
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
            }}
          />
        )}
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
            {!me ? (
              <JoinBox />
            ) : (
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
            )}
            <div>
              <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold tracking-[0.08em] uppercase">
                <Link href={`/maps/${map.type}`} className="text-crimson no-underline">
                  {typeLabel}
                </Link>
                {topics.map((t) => (
                  <Link
                    key={t}
                    href={`/maps/${t}`}
                    className="text-muted no-underline hover:text-ink"
                  >
                    · {topicLabel(t)}
                  </Link>
                ))}
              </p>
              <h1 className="mt-1 text-[32px] leading-tight font-bold tracking-[-0.02em]">
                {map.title}
              </h1>
              {facts.year && (
                <p className="mt-1 text-[15px] text-muted" data-testid="map-year">
                  Map date: {facts.year}
                </p>
              )}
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

            {me && by && (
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
            )}

            {!me ? (
              <p className="text-[15px] text-muted">
                {map.commentCount > 0
                  ? `${map.commentCount} comment${map.commentCount === 1 ? "" : "s"} · `
                  : ""}
                <Link href="/join" className="font-semibold text-ink">
                  Join to read and comment
                </Link>
              </p>
            ) : (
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
                  mine: c.authorId === me.id,
                }))}
                me={{ handle: me.handle, avatarUrl: me.avatarUrl }}
              />
            )}
          </section>
        </div>

        <section id="similar" className="mt-16 scroll-mt-6">
          <h2 className="mb-5 text-2xl font-bold">Similar maps</h2>
          {me ? (
            <MapGrid
              maps={aiPref === "hide" ? similar.filter((m) => !m.aiAssisted) : similar}
              blurAi={aiPref === "blur"}
            />
          ) : (
            <SimilarLocked images={similar.slice(0, 8).map((m) => m.imageUrl)} />
          )}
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
