"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { commentAction } from "@/app/actions/social";
import { Avatar, Button, Notice, Textarea } from "@/components/ui";
import { linkify } from "@/lib/linkify";

export type CommentItem = {
  id: string;
  body: string;
  handle: string | null;
  avatarUrl: string | null;
};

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
              { id: r.data!, body: text.replace(/\r\n/g, "\n").trim(), ...me },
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
