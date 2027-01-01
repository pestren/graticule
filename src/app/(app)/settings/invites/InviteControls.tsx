"use client";

import { useState, useTransition } from "react";
import { Button, Notice, useToast } from "@/components/ui";
import { createInviteAction, revokeInviteAction } from "./actions";

export function CreateInvite({
  disabled,
  reason,
  poster = false,
}: {
  disabled: boolean;
  reason?: string;
  poster?: boolean;
}) {
  const toast = useToast();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      setError(null);
      const r = await createInviteAction(poster);
      if (!r.ok) return setError(r.error);
      setLink(`${window.location.origin}/join?invite=${r.code}`);
    });

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    toast("Invite link copied");
  };

  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        variant={poster ? "outline" : undefined}
        onClick={create}
        disabled={pending || disabled}
        title={disabled ? reason : undefined}
      >
        {pending ? "Creating…" : poster ? "Create poster invite link" : "Create invite link"}
      </Button>
      {disabled && reason && <p className="text-sm text-muted">{reason}</p>}
      {error && <Notice tone="error">{error}</Notice>}
      {link && (
        <div className="rounded-[14px] border border-line bg-paper p-4">
          <p className="mb-2 text-sm text-muted">
            Copy it now. For safety we only keep a fingerprint of the code, so it can&apos;t be
            shown again.
          </p>
          <div className="flex items-center gap-2">
            <code
              className="min-w-0 flex-1 truncate rounded-[10px] bg-white px-3 py-2 text-sm"
              data-testid={poster ? "poster-invite-link" : "invite-link"}
            >
              {link}
            </code>
            <Button variant="outline" onClick={copy}>
              Copy
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="text-sm font-semibold text-muted hover:text-ink disabled:opacity-50"
      onClick={() =>
        start(async () => {
          if (await revokeInviteAction(id))
            toast("Invite revoked. It goes back to your 25, but still counts for today.");
          // someone joined with it a moment ago (or it ran out): the list now shows which
          else toast("Too late to revoke: this invite was just used or has expired.");
        })
      }
    >
      Revoke
    </button>
  );
}
