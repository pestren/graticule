/**
 * Deleting an account from Settings (TERMS "Ending your account", PRIVACY "Your rights").
 * In one transaction: the person's maps are taken down, their collections, follows, likes, votes,
 * notifications and unused invites are removed, comments are hidden, and the account row is
 * emptied of personal data. The handle stays reserved (status "deleted") so nobody can take it
 * over to impersonate them. Counts on other people's things are recomputed.
 * The Clerk sign-in account is deleted by the caller after this succeeds.
 */
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  collectionFollows,
  collectionMembers,
  collections,
  commentVotes,
  comments,
  follows,
  invites,
  likes,
  maps,
  notifications,
  users,
} from "@/db/schema";

export async function deleteAccount(db: DB, userId: string) {
  await db.transaction(async (tx) => {
    const now = new Date();
    // maps they posted come down everywhere
    await tx
      .update(maps)
      .set({ status: "deleted", deletedAt: now, saveCount: 0 })
      .where(and(eq(maps.ownerId, userId), isNull(maps.deletedAt)));
    // their comments disappear; votes they cast are withdrawn
    const voted = await tx
      .delete(commentVotes)
      .where(eq(commentVotes.userId, userId))
      .returning({ c: commentVotes.commentId });
    await tx.update(comments).set({ status: "deleted" }).where(eq(comments.authorId, userId));
    if (voted.length)
      await tx
        .update(comments)
        .set({
          score: sql`(select count(*)::int from ${commentVotes} where ${commentVotes.commentId} = ${comments.id})`,
        })
        .where(
          inArray(
            comments.id,
            voted.map((v) => v.c),
          ),
        );
    // likes they gave
    const liked = await tx
      .delete(likes)
      .where(eq(likes.userId, userId))
      .returning({ m: likes.mapId });
    if (liked.length)
      await tx
        .update(maps)
        .set({
          likeCount: sql`(select count(*)::int from ${likes} where ${likes.mapId} = ${maps.id})`,
        })
        .where(
          inArray(
            maps.id,
            liked.map((l) => l.m),
          ),
        );
    // collections they followed
    const followedCols = await tx
      .delete(collectionFollows)
      .where(eq(collectionFollows.userId, userId))
      .returning({ c: collectionFollows.collectionId });
    if (followedCols.length)
      await tx
        .update(collections)
        .set({
          followerCount: sql`(select count(*)::int from ${collectionFollows} where ${collectionFollows.collectionId} = ${collections.id})`,
        })
        .where(
          inArray(
            collections.id,
            followedCols.map((c) => c.c),
          ),
        );
    // their own collections (saves and follows of them go with them), and shared memberships
    await tx.delete(collectionMembers).where(eq(collectionMembers.userId, userId));
    await tx.delete(collections).where(eq(collections.ownerId, userId));
    await tx
      .delete(follows)
      .where(or(eq(follows.followerId, userId), eq(follows.followeeId, userId)));
    await tx
      .delete(notifications)
      .where(or(eq(notifications.userId, userId), eq(notifications.actorId, userId)));
    await tx
      .update(invites)
      .set({ revokedAt: now })
      .where(and(eq(invites.inviterId, userId), isNull(invites.usedAt), isNull(invites.revokedAt)));
    await tx
      .update(users)
      .set({
        status: "deleted",
        email: null,
        displayName: null,
        avatarUrl: null,
        avatarKey: null,
        bio: null,
        linkUrl: null,
      })
      .where(eq(users.id, userId));
  });
}
