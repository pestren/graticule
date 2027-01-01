"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Input, Notice, cx } from "@/components/ui";
import { HandleInput } from "@/components/ui/HandleInput";
import { prefixOf, withSuffix } from "@/lib/handles-shared";
import { INTEREST_GROUPS, MAP_TYPE_LABELS, type MapType } from "@/lib/map-types";
import {
  aiPrefAction,
  checkHandleAction,
  handleAction,
  interestsAction,
  inviteAction,
} from "./actions";

const SUPPORT = "mailto:core@pestren.com?subject=Graticule%20waitlist";

function Card({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="w-full max-w-[420px]">
      <h1 className="text-[26px] font-bold tracking-[-0.02em]">{title}</h1>
      <p className="mt-1.5 mb-6 text-[15px] text-muted">{sub}</p>
      {children}
    </section>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <ol className="mb-6 flex gap-1.5" aria-label={`Step ${step} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <li key={n} className={cx("h-1 w-10 rounded-full", n <= step ? "bg-ink" : "bg-line")} />
      ))}
    </ol>
  );
}

export function InviteStep({ initial }: { initial: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [inviter, setInviter] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const turnstileKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!turnstileKey) return;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    document.head.appendChild(s);
    (window as unknown as Record<string, unknown>).onTurnstile = (t: string) =>
      (tokenRef.current = t);
  }, [turnstileKey]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await inviteAction(code, tokenRef.current);
      if (!r.ok) return setError(r.error);
      setInviter(r.inviter ?? null);
      setTimeout(() => router.refresh(), 900);
    });
  };

  return (
    <>
      <Progress step={2} />
      <Card title="Enter your invite code" sub="Every member can invite up to 25 people.">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input
            label="Invite code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABCD-EFGH-JKMN"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            error={error ?? undefined}
          />
          {inviter && <Notice tone="ok">Invited by @{inviter}</Notice>}
          {turnstileKey && (
            <div className="cf-turnstile" data-sitekey={turnstileKey} data-callback="onTurnstile" />
          )}
          <Button
            type="submit"
            size="lg"
            disabled={pending || code.replace(/[^a-z0-9]/gi, "").length < 12}
          >
            {pending ? "Checking…" : "Next"}
          </Button>
          <p className="text-center text-sm text-muted">
            No code?{" "}
            <a href={SUPPORT} className="font-semibold text-ink">
              Join the waitlist
            </a>
          </p>
        </form>
      </Card>
    </>
  );
}

type Check = Awaited<ReturnType<typeof checkHandleAction>> | null;

export function UsernameStep({ initial }: { initial: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [check, setCheck] = useState<Check>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // live check, 300 ms after typing stops
  useEffect(() => {
    if (!value.trim()) return;
    let stale = false; // a slow answer for an older value must not overwrite the current one
    const t = setTimeout(() => {
      checkHandleAction(withSuffix(value))
        .then((r) => !stale && setCheck(r))
        .catch(() => !stale && setCheck(null));
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [value]);

  const [agreed, setAgreed] = useState(false);
  const shown = error ?? (check && !check.ok ? check.message : null);
  const suggestions = check && !check.ok ? check.suggestions : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await handleAction(withSuffix(value), agreed);
      if (!r.ok) {
        setError(r.error);
        if (r.suggestions)
          setCheck({ ok: false, problem: "taken", message: r.error, suggestions: r.suggestions });
        return;
      }
      router.refresh();
    });
  };

  return (
    <>
      <Progress step={3} />
      <Card title="Choose a username" sub="This is how others will find you">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <HandleInput
            value={value}
            onChange={(v) => {
              setValue(v);
              setError(null);
              setCheck(null);
            }}
            error={shown ?? undefined}
            hint="Every username ends in mapfolk. Type your part: a–z, 0–9, . and _, starting with a letter."
          />
          {check?.ok && (
            <p className="-mt-2 text-sm font-medium text-ok-ink">@{check.handle} is available</p>
          )}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Suggestions:</span>
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setValue(prefixOf(s))}
                  className="rounded-full border border-line px-3 py-1 font-medium hover:border-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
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
          <Button type="submit" size="lg" disabled={pending || !check?.ok || !agreed}>
            {pending ? "Saving…" : "Next"}
          </Button>
        </form>
      </Card>
    </>
  );
}

export function InterestsStep() {
  const router = useRouter();
  const [picks, setPicks] = useState<MapType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const full = picks.length >= 3;
  const toggle = (t: MapType) =>
    setPicks((p) => (p.includes(t) ? p.filter((x) => x !== t) : p.length >= 3 ? p : [...p, t]));

  return (
    <>
      <Progress step={4} />
      <Card
        title="What maps would you like to see?"
        sub="Pick up to 3. Your feed learns as you save."
      >
        <div className="flex flex-col gap-5">
          {INTEREST_GROUPS.map((g) => (
            <fieldset key={g.name}>
              <legend className="mb-2 text-xs font-semibold tracking-wide text-faint uppercase">
                {g.name}
              </legend>
              <div className="flex flex-wrap gap-2">
                {g.types.map((t) => {
                  const on = picks.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && full}
                      onClick={() => toggle(t)}
                      className={cx(
                        "flex items-center gap-2 rounded-full border px-4 py-2 text-[15px] font-medium transition",
                        on
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-white text-ink hover:border-ink",
                        !on && full && "opacity-45",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cx(
                          "grid h-5 w-5 place-items-center rounded-full text-xs",
                          on ? "bg-[#3A3935]" : "bg-paper-2",
                        )}
                      >
                        {on ? "✓" : "+"}
                      </span>
                      {MAP_TYPE_LABELS[t]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted" aria-live="polite">
              {picks.length} / 3
            </span>
            <Button
              size="lg"
              disabled={pending || picks.length === 0}
              onClick={() =>
                start(async () => {
                  const r = await interestsAction(picks);
                  if (!r.ok) return setError(r.error);
                  router.refresh();
                })
              }
            >
              Continue
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
}

const AI_OPTIONS = [
  { v: "show", t: "Show them", d: "AI-assisted maps appear like any other, with their label" },
  { v: "blur", t: "Blur them (default)", d: "Blurred until you tap to view" },
  { v: "hide", t: "Hide them", d: "Never show AI-assisted maps in my feed" },
] as const;

export function AiStep() {
  const router = useRouter();
  const [pref, setPref] = useState<string>("blur");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Progress step={5} />
      <Card title="AI-made maps" sub="How should maps made with AI help look in your feed?">
        <div role="radiogroup" aria-label="AI-made maps" className="flex flex-col gap-2.5">
          {AI_OPTIONS.map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={pref === o.v}
              onClick={() => setPref(o.v)}
              className={cx(
                "rounded-[14px] border p-4 text-left",
                pref === o.v ? "border-ink bg-paper" : "border-line hover:border-ink",
              )}
            >
              <span className="block font-semibold">{o.t}</span>
              <span className="text-sm text-muted">{o.d}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">
          Maps made with AI, from AI-classified land cover to AI art, are welcome with an AI label.
          Unlabelled AI maps are removed when reported.
        </p>
        {error && <Notice tone="error">{error}</Notice>}
        <Button
          size="lg"
          className="mt-5 w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await aiPrefAction(pref);
              if (!r.ok) return setError(r.error);
              router.push("/home");
            })
          }
        >
          Start exploring
        </Button>
      </Card>
    </>
  );
}
