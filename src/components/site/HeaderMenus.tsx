"use client";

import { publish } from "@/components/ui/live";

import { useClerk } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { followAction, markReadAction } from "@/app/actions/social";
import { Avatar, Menu, MenuItem, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";

/** "+ Create" (storyboard 09): Collection; Map post greyed out below 100 karma with a tooltip; Import and Extension "soon". */
export function CreateMenu({ canPost, karma }: { canPost: boolean; karma: number }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-4 font-semibold text-white hover:bg-ink-2 md:h-12 md:px-5"
      >
        <span aria-hidden="true" className="text-xl leading-none">
          +
        </span>{" "}
        Create
      </button>
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        label="Create"
        className="top-14 right-0 w-80"
      >
        <MenuItem
          onSelect={() => {
            setOpen(false);
            router.push("/collections/new");
          }}
        >
          <span>
            <b className="block">Collection</b>
            <span className="text-sm font-normal text-muted">
              Group maps you save. Open to everyone
            </span>
          </span>
        </MenuItem>
        {canPost ? (
          <MenuItem
            onSelect={() => {
              setOpen(false);
              router.push("/new");
            }}
          >
            <span>
              <b className="block">Map post</b>
              <span className="text-sm font-normal text-muted">Upload one map or paste a link</span>
            </span>
          </MenuItem>
        ) : (
          <span className="group/tip relative block">
            <button
              type="button"
              role="menuitem"
              aria-disabled="true"
              aria-describedby="karma-tip"
              className="flex w-full cursor-not-allowed flex-col rounded-2xl px-4 py-3.5 text-left opacity-50 focus:opacity-70"
            >
              <b>Map post</b>
              <span className="text-sm text-muted">Upload one map or paste a link</span>
            </button>
            <span
              id="karma-tip"
              role="tooltip"
              className="absolute top-1 right-[calc(100%+10px)] z-30 hidden w-60 rounded-xl bg-ink px-3.5 py-2.5 text-[13px] leading-snug text-white group-focus-within/tip:block group-hover/tip:block"
            >
              Not enough karma to post yet. Posting opens at 100 (you have {karma}).{" "}
              <Link href="/settings/profile#karma" className="text-white underline">
                See your karma in Settings
              </Link>
            </span>
          </span>
        )}
        <MenuItem disabled>
          <span>
            <b className="block">Import collection · soon</b>
            <span className="text-sm font-normal text-muted">From Pinterest, Are.na or Cosmos</span>
          </span>
        </MenuItem>
        <MenuItem disabled>
          <span>
            <b className="block">Browser extension · soon</b>
            <span className="text-sm font-normal text-muted">Save maps from any site</span>
          </span>
        </MenuItem>
      </Menu>
    </div>
  );
}

export type Note = {
  id: string;
  kind: string;
  at: string;
  read: boolean;
  actorId: string | null;
  handle: string | null;
  avatarUrl: string | null;
  mapSlug: string | null;
  mapTitle: string | null;
  iFollow: boolean;
};
export type Suggest = { id: string; handle: string | null; avatarUrl: string | null; why: string };

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};
/** Notices from Graticule itself (no person behind them): shown with the pin, in full. */
const SYSTEM = new Set(["report_outcome", "map_removed"]);
const APPEAL_EMAIL = "core@pestren.com";
const until = (iso: string) =>
  new Date(new Date(iso).getTime() + 24 * 3600e3).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const noteText = (n: Note) =>
  n.kind === "followed_back"
    ? "Followed you back"
    : n.kind === "followed"
      ? "Followed you"
      : n.kind === "invite_joined"
        ? "Joined Graticule with your invite"
        : n.kind === "saved_your_map"
          ? `Saved ${n.mapTitle ?? "your map"}`
          : n.kind === "map_removed"
            ? `Your map “${n.mapTitle ?? "a map"}” was reported and removed for breaking the Community Guidelines.`
            : "Update on your report: thanks, a moderator looked at it.";

function FollowButton({ userId, initial }: { userId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={on}
      onClick={() =>
        start(async () => {
          const want = !on;
          setOn(want);
          publish(`followers:${userId}`, { add: want ? 1 : -1 });
          const r = await followAction(userId, want);
          if (!r.ok) {
            setOn(!want);
            publish(`followers:${userId}`, { add: want ? -1 : 1 });
            return toast(r.error);
          }
          router.refresh(); // confirm the real counts
        })
      }
      className={cx(
        "h-9 shrink-0 rounded-full px-4 text-sm font-semibold",
        on ? "border border-line bg-white" : "bg-ink text-white",
      )}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}
export { FollowButton };

/** Lightning panel (storyboard 10): Today, then Suggested. Opening it marks everything read. */
export function Notifications({
  unread,
  notes,
  suggested,
}: {
  unread: number;
  notes: Note[];
  suggested: Suggest[];
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(unread);
  const toggle = () => {
    setOpen((o) => !o);
    if (!open && count > 0) {
      setCount(0);
      void markReadAction();
    }
  };
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={count ? `Notifications, ${count} new` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className="relative inline-flex size-12 items-center justify-center rounded-full hover:bg-paper"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M13 2 4 14h7l-1 8 9-12h-7z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        {count > 0 && (
          <span className="absolute top-1.5 right-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-crimson px-1 text-[11px] font-bold text-white">
            {count}
          </span>
        )}
      </button>
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        label="Notifications"
        className="top-14 right-0 w-[360px] p-4"
      >
        <h2 className="px-2 pb-2 text-sm font-semibold text-faint">Today</h2>
        {notes.length === 0 && <p className="px-2 pb-3 text-sm text-muted">Nothing new yet.</p>}
        <ul className="flex flex-col gap-1">
          {notes.slice(0, 8).map((n) => (
            <li key={n.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
              {SYSTEM.has(n.kind) ? (
                <Avatar name="Graticule" src="/seed/ogmapfolk.png" size={40} />
              ) : (
                <Avatar name={n.handle ?? "?"} src={n.avatarUrl ?? undefined} size={40} />
              )}
              <span className="min-w-0 flex-1 text-sm">
                <b>{SYSTEM.has(n.kind) ? "Graticule" : `@${n.handle ?? "someone"}`}</b>{" "}
                <span className="text-faint">· {ago(n.at)}</span>
                {SYSTEM.has(n.kind) ? (
                  <span className="block text-muted">
                    {noteText(n)}
                    {n.kind === "map_removed" && (
                      <>
                        {" "}
                        To challenge this, email{" "}
                        <a
                          href={`mailto:${APPEAL_EMAIL}?subject=${encodeURIComponent(`Challenge: ${n.mapTitle ?? "removed map"}`)}`}
                          className="font-semibold text-ink underline"
                        >
                          {APPEAL_EMAIL}
                        </a>{" "}
                        by {until(n.at)}.
                      </>
                    )}
                  </span>
                ) : (
                  <span className="block truncate text-muted">
                    {n.mapSlug ? <Link href={`/m/${n.mapSlug}`}>{noteText(n)}</Link> : noteText(n)}
                  </span>
                )}
              </span>
              {n.actorId &&
                (n.kind === "followed" ||
                  n.kind === "followed_back" ||
                  n.kind === "invite_joined") && (
                  <FollowButton userId={n.actorId} initial={n.iFollow} />
                )}
            </li>
          ))}
        </ul>
        {suggested.length > 0 && (
          <>
            <h2 className="px-2 pt-3 pb-2 text-sm font-semibold text-faint">Suggested</h2>
            <ul className="flex flex-col gap-1">
              {suggested.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-2 py-2">
                  <span className="shrink-0">
                    <Avatar name={p.handle ?? "?"} src={p.avatarUrl ?? undefined} size={40} />
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <Link
                      href={`/u/${p.handle}`}
                      title={`@${p.handle}`}
                      className="block truncate font-semibold"
                    >
                      @{p.handle}
                    </Link>
                    <span className="block truncate text-muted">{p.why}</span>
                  </span>
                  <span className="shrink-0">
                    <FollowButton userId={p.id} initial={false} />
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Menu>
    </div>
  );
}

const GRID_SIZES = ["S", "M", "L"] as const;

/** Profile menu (storyboard 10). No theme switch: light mode only. */
export function ProfileMenu({
  handle,
  name,
  avatarUrl,
  invitesLeft,
  isMod = false,
}: {
  isMod?: boolean;
  handle: string;
  name: string;
  avatarUrl: string | null;
  invitesLeft: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [grid, setGrid] = useState<(typeof GRID_SIZES)[number]>("M");
  const router = useRouter();
  const { signOut } = useClerk();
  // Apply the saved grid size to the page; the menu reads it again when opened.
  useEffect(() => {
    const g = localStorage.getItem("grid");
    if (g && (GRID_SIZES as readonly string[]).includes(g))
      document.documentElement.dataset.grid = g;
  }, []);
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Your menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          const g = localStorage.getItem("grid") as (typeof GRID_SIZES)[number] | null;
          if (g && GRID_SIZES.includes(g)) setGrid(g);
          setOpen((o) => !o);
        }}
        className="rounded-full"
      >
        <Avatar name={name} src={avatarUrl ?? undefined} size={44} />
      </button>
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        label="Your menu"
        className="top-14 right-0 w-72"
      >
        <MenuItem onSelect={() => go(`/u/${handle}`)}>View profile</MenuItem>
        <MenuItem onSelect={() => go(`/u/${handle}?tab=saved`)}>All saved maps</MenuItem>
        <MenuItem onSelect={() => go("/settings/invites")}>
          Invites
          <span className="text-sm text-faint">
            {invitesLeft === null ? "no limit" : `${invitesLeft} left`}
          </span>
        </MenuItem>
        <MenuItem onSelect={() => go("/settings/profile")}>Settings</MenuItem>
        {isMod && <MenuItem onSelect={() => go("/admin")}>Moderation</MenuItem>}
        <MenuItem
          onSelect={() => {
            setOpen(false);
            window.location.href = "mailto:core@pestren.com?subject=Graticule%20help";
          }}
        >
          Help center <span className="text-sm text-faint">core@pestren.com</span>
        </MenuItem>
        <MenuItem
          onSelect={async () => {
            setOpen(false);
            await signOut({ redirectUrl: "/sign-in" });
          }}
        >
          Switch account
        </MenuItem>
        <MenuItem
          onSelect={async () => {
            setOpen(false);
            await signOut({ redirectUrl: "/" });
          }}
        >
          Log out
        </MenuItem>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="font-medium" id="grid-size">
            Grid size
          </span>
          <span
            role="group"
            aria-labelledby="grid-size"
            className="flex gap-1 rounded-full bg-paper p-1"
          >
            {GRID_SIZES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grid === g}
                onClick={() => {
                  setGrid(g);
                  localStorage.setItem("grid", g);
                  document.documentElement.dataset.grid = g;
                }}
                className={cx(
                  "size-8 rounded-full text-sm font-semibold",
                  grid === g ? "bg-ink text-white" : "hover:bg-white",
                )}
              >
                {g}
              </button>
            ))}
          </span>
        </div>
      </Menu>
    </div>
  );
}
