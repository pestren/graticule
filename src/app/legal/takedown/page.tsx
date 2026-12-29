import Link from "next/link";
import { Suspense } from "react";
import { PublicHeader } from "@/components/site/Header";
import { TakedownForm } from "./TakedownForm";

export const metadata = { title: "Copyright takedown" };

async function Form({ searchParams }: { searchParams: Promise<{ map?: string }> }) {
  const { map } = await searchParams;
  return <TakedownForm mapSlug={map && /^[a-z0-9-]{3,80}$/.test(map) ? map : undefined} />;
}

/** Copyright notice form, linked from the Report dialog's "Copyright" reason. Open to anyone. */
export default function Page(props: PageProps<"/legal/takedown">) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full w-full max-w-[640px] px-6 pt-6 pb-20">
        <h1 className="text-[34px] font-bold tracking-[-0.02em]">Copyright takedown</h1>
        <p className="mt-2 mb-8 text-muted">
          If a map on Graticule uses your work without permission, tell us here. See our{" "}
          <Link href="/legal/copyright">Copyright Policy</Link>.
        </p>
        <Suspense fallback={null}>
          <Form searchParams={props.searchParams as Promise<{ map?: string }>} />
        </Suspense>
      </main>
    </>
  );
}
