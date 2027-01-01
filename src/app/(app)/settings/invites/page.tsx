import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db";
import {
  INVITE_LIMITS,
  inviteStats,
  listInvites,
  POSTER_INVITES,
  posterInvitesMade,
} from "@/lib/invites";
import { POSTER_DAILY } from "@/lib/karma";
import { requireMember } from "@/lib/viewer";
import { CreateInvite, RevokeButton } from "./InviteControls";

export const metadata = { title: "Invites" };

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

type Row = Awaited<ReturnType<typeof listInvites>>[number];

function inviteStatus(r: Row) {
  const expired = r.expiresAt.getTime() < Date.now();
  if (r.usedAt)
    return {
      status: r.usedByHandle ? `Joined as @${r.usedByHandle}` : "Used · picking a username",
      href: r.usedByHandle ? `/u/${r.usedByHandle}` : undefined,
      when: `Joined ${fmt(r.usedAt)}`,
      open: false,
    };
  const plain = { href: undefined, when: undefined };
  if (r.revokedAt) return { ...plain, status: "Revoked", open: false };
  if (expired) return { ...plain, status: "Expired", open: false };
  return { ...plain, status: `Waiting · expires ${fmt(r.expiresAt)}`, open: true };
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] bg-paper-2 px-4 py-3">
      <div className="text-xs font-semibold tracking-wide text-faint uppercase">{label}</div>
      <div className="mt-0.5 text-lg font-bold">{value}</div>
    </div>
  );
}

async function Invites() {
  const me = await requireMember();
  const db = getDb();
  const isAdmin = me.role === "admin"; // no invite limits (migration 0005)
  const [stats, rows, posterMade] = await Promise.all([
    inviteStats(db, me.id),
    listInvites(db, me.id),
    isAdmin ? posterInvitesMade(db) : Promise.resolve(0),
  ]);
  const posterLeft = Math.max(0, POSTER_INVITES.total - posterMade);
  const blocked = isAdmin
    ? undefined
    : stats.left === 0
      ? "You've used all 25 invites."
      : stats.today >= INVITE_LIMITS.daily
        ? "You've made 5 invites today (revoked ones count too). Try again tomorrow."
        : stats.firstWeekLeft === 0
          ? "New members can make 12 invites in their first week."
          : undefined;

  return (
    <>
      <section className="rounded-[22px] border border-line bg-white p-6">
        <h2 className="text-xs font-semibold tracking-wide text-faint uppercase">Your invites</h2>
        <p className="mt-2 mb-5">
          <span className="text-[40px] leading-none font-bold" data-testid="invites-left">
            {isAdmin ? "Unlimited" : stats.left}
          </span>{" "}
          <span className="text-muted">
            {isAdmin ? "invites (admin)" : `of ${INVITE_LIMITS.lifetime} left, for good`}
          </span>
        </p>
        <div className="mb-5 grid grid-cols-2 gap-3">
          <Stat label="Today" value={`${stats.today} / ${INVITE_LIMITS.daily}`} />
          <Stat
            label="First 7 days"
            value={stats.inFirstWeek ? `${stats.used} / ${INVITE_LIMITS.firstWeek}` : "Done"}
          />
        </div>
        <CreateInvite disabled={!!blocked} reason={blocked} />
        <p className="mt-4 text-sm text-muted">
          Codes are single-use and expire after 14 days. You can make 5 a day: revoking an unused
          code gives it back to your 25, but it still counts towards today&apos;s 5. Once someone
          joins with a code it can&apos;t be revoked. Your invite tree is public on your profile,
          and invites can be paused if the people you invite break the rules.
        </p>
      </section>

      {isAdmin && (
        <section className="mt-6 rounded-[22px] border border-line bg-white p-6">
          <h2 className="text-xs font-semibold tracking-wide text-faint uppercase">
            Poster invites
          </h2>
          <p className="mt-2 mb-5">
            <span className="text-[40px] leading-none font-bold" data-testid="poster-invites-left">
              {posterLeft}
            </span>{" "}
            <span className="text-muted">of {POSTER_INVITES.total} left</span>
          </p>
          <CreateInvite
            poster
            disabled={posterLeft === 0}
            reason={posterLeft === 0 ? "All 25 poster invites have been made." : undefined}
          />
          <p className="mt-4 text-sm text-muted">
            For people you trust to post straight away. Whoever joins with one can post up to{" "}
            {POSTER_DAILY} maps a day without waiting for 100 karma. Their maps still go through the
            usual checks and reports. Codes last {POSTER_INVITES.expiresDays} days; revoking an
            unused one gives it back.
          </p>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold">Sent</h2>
        {rows.length === 0 ? (
          <p className="text-muted">No invites yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-[18px] border border-line bg-white">
            {rows.map((r) => {
              const { status, open, href, when } = inviteStatus(r);
              return (
                <li key={r.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div>
                    <div className="font-medium">
                      {r.canPost && (
                        <span className="mr-2 rounded-full bg-paper-2 px-2 py-0.5 text-xs font-semibold text-muted">
                          Poster
                        </span>
                      )}
                      {href ? (
                        <Link href={href} className="text-ink">
                          {status}
                        </Link>
                      ) : (
                        status
                      )}
                    </div>
                    <div className="text-sm text-faint">
                      Created {fmt(r.createdAt)}
                      {when && ` · ${when}`}
                    </div>
                  </div>
                  {open && <RevokeButton id={r.id} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

export default function InvitesPage() {
  return (
    <>
      <h1 className="mb-6 text-[28px] font-bold tracking-[-0.02em]">Invites</h1>
      <Suspense fallback={<div className="h-72 rounded-[22px] bg-paper-2" />}>
        <Invites />
      </Suspense>
    </>
  );
}
