"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { commentAction } from "@/app/actions/social";
import { Button, Notice, Textarea } from "@/components/ui";

export function CommentForm({ mapId, slug }: { mapId: string; slug: string }) {
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setErr("");
        start(async () => {
          const r = await commentAction(mapId, slug, body);
          if (!r.ok) return setErr(r.error);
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
        onChange={(e) => setBody(e.target.value)}
      />
      {err && <Notice tone="error">{err}</Notice>}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={!body.trim() || pending}>
          {pending ? "Posting…" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
