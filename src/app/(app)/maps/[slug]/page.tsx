import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MapGrid } from "@/components/site/MapGrid";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { getDb } from "@/db";
import { exploreMaps } from "@/lib/explore";
import type { MapType } from "@/lib/map-types";
import { shelf, shelves, SITE } from "@/lib/seo";
import type { Topic } from "@/lib/topics";
import { STEP } from "@/lib/users";
import { getViewer } from "@/lib/viewer";

/** Up to 60 newest maps on one shelf, the same for everyone; kept a few minutes. */
async function shelfMaps(slug: string) {
  "use cache";
  cacheLife("minutes");
  const s = shelf(slug);
  if (!s) return [];
  const { items } = await exploreMaps(getDb(), {
    ...(s.kind === "topic" ? { topic: slug as Topic } : { type: slug as MapType }),
    limit: 60,
  });
  return items;
}

export async function generateMetadata({ params }: PageProps<"/maps/[slug]">): Promise<Metadata> {
  const s = shelf((await params).slug);
  if (!s) return { title: "Not found" };
  const description = `${s.blurb} Browse ${s.heading.toLowerCase()} on Graticule, each with its source and licence.`;
  return {
    title: s.heading,
    description,
    alternates: { canonical: `${SITE}/maps/${s.slug}` },
    openGraph: { title: `${s.heading} · Graticule`, description, url: `${SITE}/maps/${s.slug}` },
  };
}

async function Shelf({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = shelf(slug);
  if (!s) notFound();
  const [items, viewer] = await Promise.all([shelfMaps(slug), getViewer()]);
  const member = !!viewer && viewer.onboardingStep >= STEP.done && viewer.status === "active";
  const aiPref = member ? viewer.aiPref : "blur";
  const others = shelves().filter((x) => x.slug !== slug && x.kind === s.kind);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: s.heading,
    description: s.blurb,
    url: `${SITE}/maps/${slug}`,
    isPartOf: { "@type": "WebSite", name: "Graticule", url: SITE },
    hasPart: items
      .slice(0, 30)
      .map((m) => ({ "@type": "Map", name: m.title, url: `${SITE}/m/${m.slug}` })),
  };
  return (
    <main className="w-full px-6 pb-16 md:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <p className="mt-6 text-xs font-semibold tracking-[0.08em] text-crimson uppercase">
        <Link href="/explore" className="no-underline">
          Explore
        </Link>{" "}
        · {s.kind === "topic" ? "Topic" : "Map type"}
      </p>
      <h1 className="mt-1 text-[34px] font-bold tracking-[-0.02em]">{s.heading}</h1>
      <p className="mt-2 mb-8 max-w-[640px] text-[17px] text-ink-2">{s.blurb}</p>
      {items.length === 0 ? (
        <p className="text-muted">No maps here yet.</p>
      ) : (
        <MapGrid
          maps={aiPref === "hide" ? items.filter((m) => !m.aiAssisted) : items}
          blurAi={aiPref === "blur"}
        />
      )}
      {!member && (
        <p className="mt-10 text-[15px] text-muted">
          Graticule is invite-only for now.{" "}
          <Link href="/join" className="font-semibold text-ink">
            Join with an invite
          </Link>{" "}
          to save maps to collections and post your own.
        </p>
      )}
      <nav aria-label="More shelves" className="mt-12">
        <h2 className="mb-3 text-lg font-bold">
          {s.kind === "topic" ? "More topics" : "More map types"}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {others.map((o) => (
            <li key={o.slug}>
              <Link
                href={`/maps/${o.slug}`}
                className="inline-block rounded-full border border-line px-3.5 py-1.5 text-[15px] font-medium no-underline hover:border-ink"
              >
                {o.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}

export default function ShelfPage(props: PageProps<"/maps/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading maps" />}>
      <Shelf params={props.params} />
    </Suspense>
  );
}
