import { UserButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { AppHeader, SearchBox } from "@/components/site/Header";
import { MapGrid } from "@/components/site/MapGrid";
import { seedMaps } from "@/lib/seed-maps";
import { requireMember } from "@/lib/viewer";

export const metadata = { title: "For You" };

/** Reads the session, so it renders per request inside Suspense (cacheComponents). */
async function Feed() {
  await requireMember();
  // Placeholder feed from seed maps until the feed job exists (TODO G).
  return <MapGrid maps={seedMaps} />;
}

/** For You (screen 09). The header is static; the feed streams in. */
export default function HomePage() {
  return (
    <>
      <AppHeader active="for-you" search={<SearchBox />} actions={<UserButton />} />
      <main className="px-6 pb-10 md:px-8">
        <Suspense fallback={<p className="text-sm text-faint">Loading maps…</p>}>
          <Feed />
        </Suspense>
      </main>
    </>
  );
}
