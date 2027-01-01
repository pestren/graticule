"use client";

import { useClerk } from "@clerk/nextjs";
import { useState, useTransition } from "react";
import { deleteAccountAction } from "../actions";

/** Type your username, then delete. What goes is listed first, so nobody is surprised. */
export function DeleteAccount({ handle }: { handle: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const { signOut } = useClerk();
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start rounded-full border border-pink-ink px-5 py-2.5 font-semibold text-pink-ink"
      >
        Delete account…
      </button>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-2">
        This takes down your maps, deletes your collections, follows, likes and notifications, hides
        your comments and removes your email and profile. <b>It can&apos;t be undone.</b> Your
        username stays reserved so nobody else can pretend to be you.
      </p>
      <label className="text-sm font-semibold" htmlFor="confirm-handle">
        Type <span className="font-mono">{handle}</span> to confirm
      </label>
      <input
        id="confirm-handle"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="h-11 rounded-xl border border-line px-3"
      />
      {err && <p className="text-sm text-pink-ink">{err}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={pending || typed.trim().toLowerCase() !== handle}
          onClick={() =>
            start(async () => {
              setErr("");
              const r = await deleteAccountAction(typed);
              if (!r.ok) return setErr(r.error);
              await signOut({ redirectUrl: "/?deleted=1" });
            })
          }
          className="rounded-full bg-pink-ink px-5 py-2.5 font-semibold text-white disabled:opacity-40"
        >
          {pending ? "Deleting…" : "Delete my account"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setTyped("");
          }}
          className="rounded-full border border-line px-5 py-2.5 font-semibold"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
