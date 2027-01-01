"use client";

import { useState, useTransition } from "react";
import { Button, Notice } from "@/components/ui";
import { agreeAction } from "./actions";

export function AgreeForm() {
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await agreeAction(agreed);
          if (r?.error) setError(r.error);
        });
      }}
    >
      <label className="flex items-start gap-3 text-[15px] text-ink-2">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 size-4 accent-ink"
        />
        <span>
          I&apos;m 18 or older and I agree to the{" "}
          <a href="/legal/terms" target="_blank" rel="noopener" className="underline">
            Terms
          </a>
          ,{" "}
          <a href="/legal/privacy" target="_blank" rel="noopener" className="underline">
            Privacy Policy
          </a>{" "}
          and{" "}
          <a href="/legal/guidelines" target="_blank" rel="noopener" className="underline">
            Community Guidelines
          </a>
          .
        </span>
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" size="lg" disabled={pending || !agreed}>
        {pending ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}
