import { cacheLife } from "next/cache";
import { getDb } from "@/db";
import {
  GUEST_LIMIT,
  exploreMaps,
  pickedCollections,
  topicShelves,
  trendingSearches,
} from "@/lib/explore";
import type { MapType } from "@/lib/map-types";
import type { Topic } from "@/lib/topics";

/**
 * The parts of Explore that are the same for every visitor, kept for a few minutes so a click
 * on Explore doesn't wait on the database. Members' full grid stays live (see the page).
 */
export async function exploreShared(type?: MapType, topic?: Topic) {
  "use cache";
  cacheLife("minutes");
  const db = getDb();
  const filtered = !!(type || topic);
  const [guestPage, cols, shelves, trending] = await Promise.all([
    exploreMaps(db, { type, topic, limit: GUEST_LIMIT }),
    filtered ? Promise.resolve([]) : pickedCollections(db),
    filtered ? Promise.resolve({ top: [], more: [] }) : topicShelves(db),
    filtered ? Promise.resolve([]) : trendingSearches(db),
  ]);
  return { guestPage, cols, shelves, trending };
}
