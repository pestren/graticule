"use client";

import { useState, useTransition } from "react";
import { Button, Input, Notice, Textarea } from "@/components/ui";
import { takedownAction } from "./actions";

export function TakedownForm({ mapSlug }: { mapSlug?: string }) {
  const [f, setF] = useState({
    name: "",
    email: "",
    workUrl: "",
    statement: "",
    signature: "",
    goodFaith: false,
  });
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  if (done)
    return (
      <Notice tone="ok">
        Thanks. We&apos;ve received your notice and will reply by email, usually within 48 hours.
      </Notice>
    );
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await takedownAction({ ...f, mapSlug });
          if (!r.ok) return setErr(r.error);
          setDone(true);
        });
      }}
    >
      {mapSlug && (
        <p className="text-muted">
          About: <code>graticule.pestren.com/m/{mapSlug}</code>
        </p>
      )}
      <Input
        label="Your full name"
        required
        value={f.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <Input
        label="Email"
        type="email"
        required
        value={f.email}
        onChange={(e) => set({ email: e.target.value })}
      />
      <Input
        label="Link to your original work"
        type="url"
        required
        value={f.workUrl}
        onChange={(e) => set({ workUrl: e.target.value })}
      />
      <Textarea
        label="What is the work, and how does this post infringe it?"
        maxLength={4000}
        required
        value={f.statement}
        onChange={(e) => set({ statement: e.target.value })}
      />
      <label className="flex items-start gap-3 rounded-2xl bg-paper p-4 text-[15px]">
        <input
          type="checkbox"
          checked={f.goodFaith}
          onChange={(e) => set({ goodFaith: e.target.checked })}
          className="mt-1 size-5 accent-ink"
        />
        <span>
          I believe in good faith that this use isn&apos;t authorised by the copyright owner, its
          agent or the law. The information here is accurate, and I am the owner or authorised to
          act for the owner.
        </span>
      </label>
      <Input
        label="Signature (type your full name)"
        required
        value={f.signature}
        onChange={(e) => set({ signature: e.target.value })}
      />
      {err && <Notice tone="error">{err}</Notice>}
      <Button type="submit" disabled={pending}>
        Send notice
      </Button>
    </form>
  );
}
