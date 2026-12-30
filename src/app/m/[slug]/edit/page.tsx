import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { MemberHeader } from "@/components/site/MemberHeader";
import { ToastProvider } from "@/components/ui";
import { getMap } from "@/lib/maps";
import { requireMember } from "@/lib/viewer";
import { EditForm } from "./EditForm";

/** Edit later (I14): text and source only. The file itself can't be replaced. */
async function Body({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireMember();
  const { slug } = await params;
  const row = await getMap(getDb(), slug, me);
  if (!row || !row.mine) notFound();
  const { map, source } = row;
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="mx-auto w-full w-full max-w-[560px] px-6 pt-2 pb-16">
        <h1 className="mb-2 text-[30px] font-bold tracking-[-0.02em]">Edit map</h1>
        <p className="mb-6 text-muted">
          You can change the words and the source. The file itself can&apos;t be replaced.
        </p>
        <EditForm
          mapId={map.id}
          slug={map.slug}
          title={map.title}
          description={map.description ?? ""}
          type={map.type}
          topics={map.topics}
          aiAssisted={map.aiLabel === "assisted"}
          source={{
            origin: (source?.origin as "found" | "made") ?? "found",
            sourceUrl: source?.sourceUrl ?? "",
            maker: source?.maker ?? "",
            license: source?.license ?? "unknown",
            attest: !!source?.rightsAttestedAt,
            dataUsed: source?.dataUsed ?? "",
          }}
        />
      </main>
    </ToastProvider>
  );
}

export default function Page(props: PageProps<"/m/[slug]/edit">) {
  return (
    <Suspense fallback={null}>
      <Body params={props.params} />
    </Suspense>
  );
}
