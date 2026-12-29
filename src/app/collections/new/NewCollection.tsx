"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createCollectionAction } from "@/app/actions/social";
import { Button, Input, Notice, Textarea, Toggle } from "@/components/ui";

export function NewCollection() {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [priv, setPriv] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createCollectionAction({ name, description: desc, private: priv });
          if (!r.ok || !r.data) return setErr(r.ok ? "Try again." : r.error);
          router.push(`/c/${r.data.slug}`);
        });
      }}
    >
      <Input
        label="Name"
        required
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Textarea
        label="Description (optional)"
        maxLength={300}
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
      />
      <Toggle
        label="Make private"
        description="Only you and people you add can see it"
        checked={priv}
        onChange={setPriv}
      />
      {err && <Notice tone="error">{err}</Notice>}
      <Button type="submit" disabled={!name.trim() || pending}>
        Create collection
      </Button>
    </form>
  );
}
