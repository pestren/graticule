import { getDb } from "@/db";
import { inviteStats } from "@/lib/invites";
import { dailyPostLimit } from "@/lib/karma";
import { mediaUrl } from "@/lib/media";
import { listNotifications, suggestedPeople, unreadCount } from "@/lib/social";
import type { User } from "@/lib/users";
import { AppHeader, SearchBox, type HeaderTab } from "./Header";
import { CreateMenu, Notifications, ProfileMenu } from "./HeaderMenus";

/** The signed-in header with Create, the lightning panel and the profile menu (storyboard 09/10). */
export async function MemberHeader({
  me,
  active,
  q,
}: {
  me: User;
  active?: HeaderTab;
  q?: string;
}) {
  const db = getDb();
  const [unread, notes, suggested, invites] = await Promise.all([
    unreadCount(db, me.id),
    listNotifications(db, me.id),
    suggestedPeople(db, me.id, 4),
    inviteStats(db, me.id),
  ]);
  const limit = dailyPostLimit(me);
  return (
    <AppHeader
      active={active}
      search={<SearchBox defaultValue={q} />}
      actions={
        <>
          <CreateMenu canPost={limit === null || limit > 0} karma={me.karma} />
          <Notifications
            unread={unread}
            notes={notes.map((n) => ({
              id: n.id,
              kind: n.kind,
              at: n.at.toISOString(),
              read: !!n.readAt,
              actorId: n.actorId,
              handle: n.handle,
              avatarUrl: n.avatarUrl,
              mapSlug: n.mapSlug,
              mapTitle: n.mapTitle,
              iFollow: !!n.iFollow,
            }))}
            suggested={suggested.map((p) => ({
              id: p.id,
              handle: p.handle,
              avatarUrl: p.avatarUrl,
              why: p.why,
            }))}
          />
          <ProfileMenu
            handle={me.handle ?? ""}
            name={me.displayName ?? me.handle ?? "You"}
            avatarUrl={me.avatarKey ? mediaUrl(me.avatarKey) : me.avatarUrl}
            invitesLeft={me.role === "admin" ? null : invites.left}
            isMod={me.role === "admin" || me.role === "moderator"}
          />
        </>
      }
    />
  );
}
