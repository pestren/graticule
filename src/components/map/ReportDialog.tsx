"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reportAction } from "@/app/actions/social";
import { Button, Dialog, Notice, Textarea } from "@/components/ui";
import { cx } from "@/components/ui/cx";

const REASONS = [
  {
    id: "copyright",
    t: "Copyright",
    d: "Someone else's work, or a copy of their design, posted without permission",
  },
  { id: "source", t: "Missing or wrong source", d: "The link, maker or licence is wrong" },
  { id: "ai", t: "AI-made, not labelled", d: "Made or helped by AI, without the AI label" },
  { id: "fake", t: "Fake or misleading", d: "A made-up map shown as real" },
  { id: "privacy", t: "Shows private information", d: "Someone's home, address or personal data" },
  { id: "sensitive", t: "Sensitive site", d: "Shows a site that could put people at risk" },
  { id: "spam", t: "Spam", d: "Ads, scams or the same map again and again" },
  { id: "hate", t: "Hate or harassment", d: "Attacks a person or a group" },
  { id: "adult", t: "Nudity or graphic violence", d: "Not allowed anywhere on Graticule" },
  { id: "other", t: "Something else", d: "Tell us in a few words" },
];

/** Report dialog (storyboard 10): 10 reasons, copyright goes on to the takedown form, then a thanks state. */
export function ReportDialog({
  open,
  onClose,
  target,
  mapSlug,
}: {
  open: boolean;
  onClose: () => void;
  target: { type: "map" | "comment" | "user" | "collection"; id: string };
  mapSlug?: string;
}) {
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"form" | "done" | "dupe">("form");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const close = () => {
    onClose();
    setTimeout(() => {
      setState("form");
      setReason("");
      setNote("");
      setError("");
    }, 200);
  };

  return (
    <Dialog open={open} onClose={close} title="Report this map">
      {state === "form" ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">Report this {target.type}</h2>
              <p className="mt-1 text-sm text-muted">
                Reports are private. The poster isn&apos;t told who reported.
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={close} className="text-xl">
              ✕
            </button>
          </div>
          <fieldset className="flex max-h-[46vh] flex-col gap-1 overflow-y-auto">
            <legend className="sr-only">Reason</legend>
            {REASONS.map((r) => (
              <label
                key={r.id}
                className={cx(
                  "flex cursor-pointer items-start gap-3 rounded-2xl px-3 py-2.5",
                  reason === r.id ? "bg-paper-2" : "hover:bg-paper",
                )}
              >
                <input
                  type="radio"
                  name="reason"
                  value={r.id}
                  checked={reason === r.id}
                  onChange={() => setReason(r.id)}
                  className="mt-1.5 accent-ink"
                />
                <span>
                  <b className="block">{r.t}</b>
                  <span className="text-sm text-muted">{r.d}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {reason === "copyright" ? (
            <Notice>
              Copyright claims need a few legal details from the rights holder.{" "}
              <Link
                href={`/legal/takedown${mapSlug ? `?map=${mapSlug}` : ""}`}
                className="underline"
              >
                Open the takedown form
              </Link>
              .
            </Notice>
          ) : (
            reason && (
              <Textarea
                label="Anything else? (optional)"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <Button
            disabled={!reason || pending}
            onClick={() =>
              start(async () => {
                const r = await reportAction(target, reason, note);
                if (!r.ok) setError(r.error);
                else setState(r.data === "duplicate" ? "dupe" : "done");
              })
            }
          >
            {pending ? "Sending…" : "Send report"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold">
            {state === "dupe" ? "You've already reported this" : "Thanks, we'll take a look"}
          </h2>
          <p className="text-muted">
            A moderator reviews reports within 48 hours. We&apos;ve hidden this map from your feed.
            You&apos;ll get an email with the outcome.
          </p>
          <Button onClick={close}>Done</Button>
        </div>
      )}
    </Dialog>
  );
}
