import { Suspense } from "react";
import { getDb } from "@/db";
import { DAILY_CAP, KARMA, karmaHistory, LEVELS, levelLabel, POST_AT } from "@/lib/karma";
import { mediaUrl } from "@/lib/media";
import { nextHandleChange } from "@/lib/profile";
import { requireMember } from "@/lib/viewer";
import { ProfileForm } from "./ProfileForm";

export const metadata = { title: "Profile settings" };

const REASON: Record<string, string> = {
  comment_upvote: "Someone upvoted your comment",
  collection_follow: "Someone followed your collection",
  source_confirmed: "A source you added was confirmed",
  daily_streak: "Daily streak",
  mod_adjust: "Moderator adjustment",
  seed: "Starting karma",
};

async function Body() {
  const me = await requireMember();
  const history = await karmaHistory(getDb(), me.id, 8);
  const next = LEVELS.find((l) => l.at > me.karma);
  const lock = nextHandleChange(me);
  const pct = Math.min(100, Math.round((me.karma / POST_AT) * 100));
  return (
    <div className="flex flex-col gap-10">
      <h1 className="text-[30px] font-bold tracking-[-0.02em]">Profile</h1>
      <ProfileForm
        name={me.displayName ?? ""}
        handle={me.handle ?? ""}
        bio={me.bio ?? ""}
        link={me.linkUrl ?? ""}
        avatar={me.avatarKey ? mediaUrl(me.avatarKey) : me.avatarUrl}
        showLevel={me.showLevel}
        handleLocked={
          lock ? lock.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null
        }
      />
      <section
        id="karma"
        aria-labelledby="karma-h"
        className="scroll-mt-6 rounded-[20px] border border-line p-6"
      >
        <h2 id="karma-h" className="text-xl font-bold">
          Karma
        </h2>
        <p className="mt-1 text-[17px]" data-testid="karma-line">
          <b className="tabular-nums">{me.karma}</b> · {levelLabel(me.level)}.{" "}
          {me.role === "admin"
            ? "Admins can post without karma."
            : me.karma < POST_AT
              ? `Posting maps opens at ${POST_AT}.`
              : next
                ? `${next.label} at ${next.at.toLocaleString()}.`
                : ""}
        </p>
        {me.karma < POST_AT && me.role !== "admin" && (
          <div
            className="mt-3 h-2 rounded-full bg-line"
            role="progressbar"
            aria-label="Karma toward posting"
            aria-valuenow={me.karma}
            aria-valuemin={0}
            aria-valuemax={POST_AT}
          >
            <div className="h-2 rounded-full bg-ink" style={{ width: `${pct}%` }} />
          </div>
        )}
        <h3 className="mt-5 font-semibold">How to earn</h3>
        <ul className="mt-2 grid gap-1 text-[15px] text-ink-2">
          <li>+{KARMA.comment_upvote} someone upvotes your comment</li>
          <li>+{KARMA.collection_follow} someone follows your collection</li>
          <li>+{KARMA.source_confirmed} a source you added is confirmed</li>
          <li>+{KARMA.daily_streak} a day you save or comment</li>
        </ul>
        <p className="mt-2 text-sm text-faint">Up to {DAILY_CAP} a day. No cash value.</p>
        {history.length > 0 && (
          <>
            <h3 className="mt-5 font-semibold">Recent</h3>
            <ul className="mt-2 flex flex-col gap-1 text-[15px]">
              {history.map((h, i) => (
                <li key={i} className="flex justify-between gap-4">
                  <span>{REASON[h.reason] ?? h.reason}</span>
                  <span className="font-semibold tabular-nums">
                    {h.delta > 0 ? "+" : ""}
                    {h.delta}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
