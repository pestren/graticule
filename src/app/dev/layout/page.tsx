import { notFound } from "next/navigation";
import { AppHeader, PublicHeader, SearchBox } from "@/components/site/Header";
import { MapGrid } from "@/components/site/MapGrid";
import { Avatar, Button } from "@/components/ui";
import { seedMaps } from "@/lib/seed-maps";

export const metadata = { title: "Layout" };

export default function LayoutPreview() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="flex flex-col gap-10 pb-10">
      <PublicHeader active="explore" />
      <AppHeader
        active="for-you"
        search={<SearchBox />}
        actions={
          <>
            <Button variant="outline">+ Create</Button>
            <Avatar name="mapfolk" />
          </>
        }
      />
      <div className="px-6 md:px-8">
        <MapGrid maps={seedMaps.map((m, i) => ({ ...m, aiAssisted: i === 6 }))} blurAi />
      </div>
    </main>
  );
}
