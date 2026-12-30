"use server";

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { exploreMaps } from "@/lib/explore";
import { isMapType } from "@/lib/map-types";
import { isTopic } from "@/lib/topics";

/** Next page of Explore for infinite scroll. Members only: visitors stop at the first 20. */
export async function loadMoreMaps(type: string | null, cursor: string, topic?: string | null) {
  const { userId } = await auth();
  if (!userId) return { items: [], next: null };
  return exploreMaps(getDb(), {
    type: type && isMapType(type) ? type : undefined,
    topic: topic && isTopic(topic) ? topic : undefined,
    cursor,
  });
}
