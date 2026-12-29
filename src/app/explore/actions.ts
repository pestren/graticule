"use server";

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { exploreMaps } from "@/lib/explore";
import { isMapType } from "@/lib/map-types";

/** Next page of Explore for infinite scroll. Members only: visitors stop at the first 20. */
export async function loadMoreMaps(type: string | null, cursor: string) {
  const { userId } = await auth();
  if (!userId) return { items: [], next: null };
  return exploreMaps(getDb(), { type: type && isMapType(type) ? type : undefined, cursor });
}
