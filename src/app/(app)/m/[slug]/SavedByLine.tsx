"use client";

import { useLive } from "@/components/ui/live";

/** "You and 2 others": changes the moment you save or unsave on this page. */
export function SavedByLine({ mapId, others, me }: { mapId: string; others: number; me: boolean }) {
  const mine = useLive(`saved:${mapId}`, me);
  const text = mine
    ? others === 0
      ? "You"
      : `You and ${others} ${others === 1 ? "other" : "others"}`
    : others === 0
      ? "No one yet"
      : `${others} ${others === 1 ? "person" : "people"}`;
  return <p className="mt-1 font-semibold">{text}</p>;
}
