import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { MapGrid } from "@/components/site/MapGrid";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { getCollection } from "@/lib/maps";
import { requireMember } from "@/lib/viewer";

/** A collection. Private ones are a 404 for everyone but their owner (F6). */
async function Collection({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireMember();
  const { slug } = await params;
  const c = await getCollection(getDb(), slug, me.id);
  if (!c) notFound();
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="px-6 pb-16 md:px-8">
        <header className="mx-auto mb-8 max-w-[720px] text-center">
          <h1 className="text-[34px] font-bold tracking-[-0.02em]">{c.col.name}</h1>
          <p className="mt-1 text-muted">
            {c.maps.length} maps · @{c.handle}
            {c.col.visibility === "private" && " · Private"}
          </p>
          {c.col.description && <p className="mt-3 text-ink-2">{c.col.description}</p>}
        </header>
        {c.maps.length ? (
          <MapGrid maps={c.maps} blurAi={me.aiPref === "blur"} />
        ) : (
          <p className="text-center text-muted">No maps here yet. Use Save on any map to add it.</p>
        )}
      </main>
    </ToastProvider>
  );
}

export default function Page(props: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-faint">Loading…</p>}>
      <Collection params={props.params} />
    </Suspense>
  );
}
