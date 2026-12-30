"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { commentAction, commentVoteAction } from "@/app/actions/social";
import { Avatar, Button, Notice, Textarea } from "@/components/ui";
import { linkify } from "@/lib/linkify";

export type CommentItem = {
  id: string;
  body: string;
  handle: string | null;
  avatarUrl: string | null;
  score: number;
  voted: boolean;
  mine: boolean;
};

/** ▲ and the count. Your own comments show the count only; one request at a time. */
function Upvote({ c }: { c: CommentItem }) {
  const [voted, setVoted] = useState(c.voted);
  const [score, setScore] = useState(c.score);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (c.mine)
    return (
      <span className="text-xs text-faint tabular-nums" aria-label={`${score} upvotes`}>
        ▲ {score}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-pressed={voted}
        aria-label={voted ? "Remove upvote" : "Upvote"}
        aria-busy={busy}
        onClick={async () => {
          if (busy) return;
          const want = !voted;
          setBusy(true);
          setErr("");
          setVoted(want);
          setScore((n) => Math.max(0, n + (want ? 1 : -1)));
          const r = await commentVoteAction(c.id, want);
          setBusy(false);
          if (r.ok && r.data) {
            setVoted(r.data.voted);
            setScore(r.data.score);
          } else {
            setVoted(!want);
            setScore((n) => Math.max(0, n + (want ? -1 : 1)));
            if (!r.ok) setErr(r.error);
          }
        }}
        className={
          "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold tabular-nums " +
          (voted ? "border-ink bg-ink text-white" : "border-line text-muted hover:text-ink")
        }
      >
        ▲ {score}
      </button>
      {err && <span className="text-xs text-pink-ink">{err}</span>}
    </span>
  );
}

function CommentBody({ body }: { body: string }) {
  return (
    <p className="break-words whitespace-pre-line text-ink-2" data-testid="comment-body">
      {linkify(body).map((p, i) =>
        p.href ? (
          <a
            key={i}
            href={p.href}
            rel="nofollow ugc noopener"
            target="_blank"
            className="underline"
          >
            {p.text}
          </a>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

/**
 * The comment thread and its box. A comment shows in the list the moment the server has saved
 * it (with its real id), so it never blinks out while the page reloads; the reloaded list then
 * takes over without doubling it.
 */
export function Comments({
  mapId,
  slug,
  initial,
  me,
}: {
  mapId: string;
  slug: string;
  initial: CommentItem[];
  me: { handle: string | null; avatarUrl: string | null };
}) {
  const [mine, setMine] = useState<CommentItem[]>([]);
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const known = new Set(initial.map((c) => c.id));
  const list = [...initial, ...mine.filter((c) => !known.has(c.id))];
  return (
    <div>
      <h2 className="mb-3 font-semibold">Comments · {list.length}</h2>
      <ul className="mb-4 flex flex-col gap-4">
        {list.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar name={c.handle ?? "?"} src={c.avatarUrl ?? undefined} size={36} />
            <div className="min-w-0 text-[15px]">
              <b>@{c.handle}</b>
              <CommentBody body={c.body} />
              <div className="mt-1">
                <Upvote c={c} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending || !body.trim()) return;
          setErr("");
          const text = body;
          start(async () => {
            const r = await commentAction(mapId, slug, text);
            if (!r.ok || !r.data) return setErr(r.ok ? "Something went wrong." : r.error);
            setMine((m) => [
              ...m,
              {
                id: r.data!,
                body: text.replace(/\r\n/g, "\n").trim(),
                ...me,
                score: 0,
                voted: false,
                mine: true,
              },
            ]);
            setBody("");
            router.refresh();
          });
        }}
      >
        <Textarea
          label="Add a comment"
          hideLabel
          placeholder="Add a comment"
          maxLength={1000}
          value={body}
          disabled={pending}
          onChange={(e) => setBody(e.target.value)}
        />
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!body.trim() || pending}>
            {pending ? "Posting…" : "Comment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
