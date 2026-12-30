"use client";

import { useState, useTransition } from "react";
import { Notice, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { INTEREST_GROUPS, MAP_TYPE_LABELS } from "@/lib/map-types";
import { saveFeedAction } from "../actions";

const AI = [
  { id: "show", t: "Show", d: "Show AI-assisted maps with a label" },
  { id: "blur", t: "Blur", d: "Blur them until you tap to view (default)" },
  { id: "hide", t: "Hide", d: "Don't show AI-assisted maps in my feeds" },
];

export function FeedForm({ interests, aiPref }: { interests: string[]; aiPref: string }) {
  const [picks, setPicks] = useState(interests);
  const [ai, setAi] = useState(aiPref);
  const [err, setErr] = useState("");
  const [, start] = useTransition();
  const toast = useToast();
  const save = (p: { interests?: string[]; aiPref?: string }) =>
    start(async () => {
      const r = await saveFeedAction(p);
      if (!r.ok) return setErr(r.error);
      setErr("");
      toast("Saved");
    });
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-xl font-bold">What maps would you like to see?</h2>
        <p className="mt-1 text-muted">Pick up to 3. For You starts with these.</p>
        {INTEREST_GROUPS.map((g) => (
          <div key={g.name} className="mt-4">
            <h3 className="mb-2 text-sm font-semibold text-faint">{g.name}</h3>
            <div className="flex flex-wrap gap-2">
              {g.types.map((t) => {
                const on = picks.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const next = on ? picks.filter((x) => x !== t) : [...picks, t];
                      if (next.length > 3) return setErr("Pick up to 3.");
                      if (next.length === 0) return setErr("Pick at least one.");
                      setPicks(next);
                      save({ interests: next });
                    }}
                    className={cx(
                      "h-11 rounded-full px-5 font-semibold",
                      on ? "bg-ink text-white" : "border border-line-2 hover:bg-paper",
                    )}
                  >
                    {MAP_TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h2 className="text-xl font-bold">AI-assisted maps</h2>
        <div role="radiogroup" aria-label="AI-assisted maps" className="mt-3 flex flex-col gap-2">
          {AI.map((o) => (
            <label
              key={o.id}
              className={cx(
                "flex cursor-pointer gap-3 rounded-2xl px-4 py-3",
                ai === o.id ? "bg-paper-2" : "hover:bg-paper",
              )}
            >
              <input
                type="radio"
                name="ai"
                checked={ai === o.id}
                onChange={() => {
                  setAi(o.id);
                  save({ aiPref: o.id });
                }}
                className="mt-1 accent-ink"
              />
              <span>
                <b className="block">{o.t}</b>
                <span className="text-sm text-muted">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
      </section>
      {err && <Notice tone="error">{err}</Notice>}
    </div>
  );
}
