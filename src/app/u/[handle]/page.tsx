import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { FollowButton } from "@/components/site/HeaderMenus";
import { MapGrid } from "@/components/site/MapGrid";
import { MemberHeader } from "@/components/site/MemberHeader";
import { Avatar, ToastProvider } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { levelLabel } from "@/lib/karma";
import { mediaUrl } from "@/lib/media";
import { mySavedMaps, profileByHandle } from "@/lib/social";
import { requireMember } from "@/lib/viewer";

/** Profile (a first version of screen 12): maps, collections, and for yourself, saved maps. */
async function Profile(props: PageProps<"/u/[handle]">) {
  const me = await requireMember();
  const { handle } = await props.params;
  const { tab = "maps" } = (await props.searchParams) as { tab?: string };
  const db = getDb();
  const p = await profileByHandle(db, decodeURIComponent(handle), me.id);
  if (!p) notFound();
  const saved = p.mine && tab === "saved" ? await mySavedMaps(db, me.id) : [];
  const u = p.user;
  const tabs = [
    { id: "maps", label: `Maps ${p.maps.length}` },
    { id: "collections", label: `Collections ${p.collections.length}` },
    ...(p.mine ? [{ id: "saved", label: "Saved" }] : []),
  ];
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="px-6 pb-16 md:px-8">
        <header className="mx-auto flex max-w-[640px] flex-col items-center gap-3 text-center">
          <Avatar
            name={u.displayName ?? u.handle ?? "?"}
            src={(u.avatarKey ? mediaUrl(u.avatarKey) : u.avatarUrl) ?? undefined}
            size={96}
          />
          <h1 className="text-[30px] font-bold tracking-[-0.02em]">
            {u.displayName ?? `@${u.handle}`}
          </h1>
          <p className="text-muted">
            @{u.handle}
            {u.showLevel && ` · ${levelLabel(u.level)}`}
          </p>
          <p className="text-[15px]">
            <b>{p.followers}</b> {p.followers === 1 ? "Follower" : "Followers"} ·{" "}
            <b>{p.following}</b> Following
          </p>
          {u.bio && <p className="text-ink-2">{u.bio}</p>}
          {u.linkUrl && (
            <a href={u.linkUrl} rel="nofollow ugc noopener" target="_blank" className="underline">
              {u.linkUrl.replace(/^https?:\/\//, "")}
            </a>
          )}
          {p.mine ? (
            <Link
              href="/settings/profile"
              className="rounded-full border border-line px-5 py-2.5 font-semibold no-underline"
            >
              Edit profile
            </Link>
          ) : (
            <FollowButton userId={u.id} initial={p.iFollow} />
          )}
        </header>
        <nav aria-label="Profile" className="my-8 flex justify-center gap-2">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={`/u/${u.handle}?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={cx(
                "rounded-full px-5 py-2.5 font-semibold no-underline",
                tab === t.id ? "bg-ink text-white" : "hover:bg-paper",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {tab === "collections" ? (
          <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {p.collections.map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} className="block no-underline">
                  <div className="aspect-square overflow-hidden rounded-[14px] bg-paper-2">
                    {c.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.cover} alt="" className="size-full object-cover" />
                    )}
                  </div>
                  <b className="mt-2 block">{c.name}</b>
                  <span className="text-sm text-faint">
                    {c.itemCount} maps{c.visibility === "private" ? " · Private" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          (() => {
            const list = tab === "saved" ? saved : p.maps;
            return list.length ? (
              <MapGrid maps={list} blurAi={me.aiPref === "blur"} />
            ) : (
              <p className="text-center text-muted">
                {tab === "saved" ? "Nothing saved yet." : "No maps posted yet."}
              </p>
            );
          })()
        )}
      </main>
    </ToastProvider>
  );
}

export default function Page(props: PageProps<"/u/[handle]">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-faint">Loading…</p>}>
      <Profile {...props} />
    </Suspense>
  );
}
