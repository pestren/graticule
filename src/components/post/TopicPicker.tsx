"use client";

import { cx } from "@/components/ui/cx";
import { MAX_TOPICS, TOPICS, suggestTopics } from "@/lib/topics";

/**
 * Up to 3 topics, as toggle chips. Until the poster picks any, the ones we'd suggest from the title
 * and description are outlined, and those are what get saved if nothing is picked.
 */
export function TopicPicker({
  value,
  onChange,
  title,
  description,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  title: string;
  description: string;
}) {
  const suggested = value.length ? [] : suggestTopics(title, description);
  const full = value.length >= MAX_TOPICS;
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">Topics</legend>
      <p className="mb-2 text-sm text-muted">
        What it&apos;s about. Pick up to {MAX_TOPICS}.
        {suggested.length > 0 && " We'll use the dotted ones if you don't pick."}
      </p>
      <div className="flex flex-wrap gap-2">
        {TOPICS.map((t) => {
          const on = value.includes(t.slug);
          return (
            <button
              key={t.slug}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onChange(on ? value.filter((v) => v !== t.slug) : [...value, t.slug])}
              className={cx(
                "h-9 rounded-full px-3.5 text-[14px] font-semibold disabled:opacity-40",
                on
                  ? "bg-ink text-white"
                  : suggested.includes(t.slug)
                    ? "border border-dashed border-ink hover:bg-paper"
                    : "border border-line-2 hover:bg-paper",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
