import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { getDb } from "@/db";
import { MapGrid } from "@/components/site/MapGrid";
import { getCollection } from "@/lib/maps";
import { requireMember } from "@/lib/viewer";
import { followsCollection } from "@/lib/votes";
import { FollowCollection } from "./FollowCollection";

/** A collection. Private ones are a 404 for everyone but their owner (F6). */
async function Collection({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireMember();
  const { slug } = await params;
  const c = await getCollection(getDb(), slug, me.id);
  if (!c) notFound();
  const mine = c.col.ownerId === me.id;
  const following = mine ? false : await followsCollection(getDb(), me.id, c.col.id);
  return (
    <>
      <main className="px-6 pb-16 md:px-8">
        <header className="mx-auto mb-8 max-w-[720px] text-center">
          <h1 className="text-[34px] font-bold tracking-[-0.02em]">{c.col.name}</h1>
          <p className="mt-1 text-muted">
            {c.maps.length} maps ·{" "}
            <Link href={`/u/${c.handle}`} className="font-semibold text-ink">
              @{c.handle}
            </Link>
            {c.col.visibility === "private" && " · Private"}
            {mine && c.col.visibility === "public" && ` · ${c.col.followerCount} followers`}
          </p>
          {c.col.description && <p className="mt-3 text-ink-2">{c.col.description}</p>}
          {!mine && c.col.visibility === "public" && (
            <FollowCollection id={c.col.id} initial={following} followers={c.col.followerCount} />
          )}
        </header>
        {c.maps.length ? (
          <MapGrid maps={c.maps} blurAi={me.aiPref === "blur"} />
        ) : (
          <p className="text-center text-muted">No maps here yet. Use Save on any map to add it.</p>
        )}
      </main>
    </>
  );
}

export default function Page(props: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading" />}>
      <Collection params={props.params} />
    </Suspense>
  );
}
