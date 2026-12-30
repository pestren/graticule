/**
 * The two ways to earn karma from other people (PRODUCT_RULES "Karma and levels"):
 * - an upvote on your comment: +2 to the comment's author;
 * - a follow on your public collection: +3 to its owner.
 * Rules that stop faking: one vote / follow per person (the tables' keys), never your own, only
 * on things everyone can see, and the karma for one person's vote or follow is paid once ever
 * (karma_once: ref = that person), so un-voting and voting again earns nothing more. Karma is
 * also capped at 30 a day (lib/karma.ts) and accounts come only by invite.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { collectionFollows, collections, commentVotes, comments, maps } from "@/db/schema";
import { award } from "./karma";
import { UserError } from "./maps";

export async function setCommentVote(
  db: DB,
  userId: string,
  commentId: string,
  on: boolean,
): Promise<{ voted: boolean; score: number }> {
  const [c] = await db
    .select({ authorId: comments.authorId })
    .from(comments)
    .innerJoin(maps, eq(maps.id, comments.mapId))
    .where(
      and(
        eq(comments.id, commentId),
        eq(comments.status, "visible"),
        eq(maps.status, "ready"),
        isNull(maps.deletedAt),
      ),
    );
  if (!c) throw new UserError("This comment isn't available.");
  if (c.authorId === userId) throw new UserError("You can't upvote your own comment.");
  const added = await db.transaction(async (tx) => {
    const ins = on
      ? await tx
          .insert(commentVotes)
          .values({ userId, commentId })
          .onConflictDoNothing()
          .returning({ u: commentVotes.userId })
      : [];
    if (!on)
      await tx
        .delete(commentVotes)
        .where(and(eq(commentVotes.userId, userId), eq(commentVotes.commentId, commentId)));
    return ins.length > 0;
  });
  const [r] = await db
    .update(comments)
    .set({
      score: sql`(select count(*)::int from ${commentVotes} where ${commentVotes.commentId} = ${commentId})`,
    })
    .where(eq(comments.id, commentId))
    .returning({ score: comments.score });
  if (added)
    await award(db, c.authorId, "comment_upvote", { type: `comment:${commentId}`, id: userId });
  return { voted: on, score: r?.score ?? 0 };
}

export async function setCollectionFollow(
  db: DB,
  userId: string,
  collectionId: string,
  on: boolean,
): Promise<{ following: boolean; followers: number }> {
  const [col] = await db
    .select({ ownerId: collections.ownerId, visibility: collections.visibility })
    .from(collections)
    .where(eq(collections.id, collectionId));
  if (!col || (col.visibility !== "public" && col.ownerId !== userId))
    throw new UserError("This collection isn't available.");
  if (col.ownerId === userId) throw new UserError("You can't follow your own collection.");
  const added = await db.transaction(async (tx) => {
    const ins = on
      ? await tx
          .insert(collectionFollows)
          .values({ userId, collectionId })
          .onConflictDoNothing()
          .returning({ u: collectionFollows.userId })
      : [];
    if (!on)
      await tx
        .delete(collectionFollows)
        .where(
          and(
            eq(collectionFollows.userId, userId),
            eq(collectionFollows.collectionId, collectionId),
          ),
        );
    return ins.length > 0;
  });
  const [r] = await db
    .update(collections)
    .set({
      followerCount: sql`(select count(*)::int from ${collectionFollows} where ${collectionFollows.collectionId} = ${collectionId})`,
    })
    .where(eq(collections.id, collectionId))
    .returning({ n: collections.followerCount });
  if (added)
    await award(db, col.ownerId, "collection_follow", {
      type: `collection:${collectionId}`,
      id: userId,
    });
  return { following: on, followers: r?.n ?? 0 };
}

export async function myCommentVotes(db: DB, userId: string, commentIds: string[]) {
  if (!commentIds.length) return new Set<string>();
  const rows = await db
    .select({ id: commentVotes.commentId })
    .from(commentVotes)
    .where(and(eq(commentVotes.userId, userId), inArray(commentVotes.commentId, commentIds)));
  return new Set(rows.map((r) => r.id));
}

export async function followsCollection(db: DB, userId: string, collectionId: string) {
  const [r] = await db
    .select({ u: collectionFollows.userId })
    .from(collectionFollows)
    .where(
      and(eq(collectionFollows.userId, userId), eq(collectionFollows.collectionId, collectionId)),
    )
    .limit(1);
  return !!r;
}
