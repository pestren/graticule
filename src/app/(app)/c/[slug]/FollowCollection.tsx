"use client";

import { useState } from "react";
import { collectionFollowAction } from "@/app/actions/social";
import { cx } from "@/components/ui/cx";

/** Follow a public collection; the count beside it is the real one from the server. */
export function FollowCollection({
  id,
  initial,
  followers,
}: {
  id: string;
  initial: boolean;
  followers: number;
}) {
  const [on, setOn] = useState(initial);
  const [n, setN] = useState(followers);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-pressed={on}
          aria-busy={busy}
          onClick={async () => {
            if (busy) return;
            const want = !on;
            setBusy(true);
            setErr("");
            setOn(want);
            setN((x) => Math.max(0, x + (want ? 1 : -1)));
            const r = await collectionFollowAction(id, want);
            setBusy(false);
            if (r.ok && r.data) {
              setOn(r.data.following);
              setN(r.data.followers);
            } else {
              setOn(!want);
              setN((x) => Math.max(0, x + (want ? -1 : 1)));
              if (!r.ok) setErr(r.error);
            }
          }}
          className={cx(
            "h-10 rounded-full px-5 text-sm font-semibold",
            on ? "border border-line bg-white" : "bg-ink text-white",
          )}
        >
          {on ? "Following" : "Follow collection"}
        </button>
        <span className="text-sm text-muted tabular-nums">
          {n} {n === 1 ? "follower" : "followers"}
        </span>
      </div>
      {err && <p className="text-sm text-pink-ink">{err}</p>}
    </div>
  );
}
