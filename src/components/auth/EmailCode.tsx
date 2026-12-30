"use client";

import { useSignIn, useSignUp } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { executeProtectCheck } from "@clerk/shared/internal/clerk-js/protectCheck";

/**
 * Passwordless email: type your email, get a 6-digit code, done (decision 2026-12-29: Google or
 * email code, never passwords). Existing accounts sign in; new emails sign up; both land on /home,
 * which sends new members to the invite step.
 */
type Err = {
  code?: string;
  message?: string;
  longMessage?: string;
  errors?: Array<{ code?: string; message?: string; longMessage?: string }>;
} | null;

const firstCode = (e: Err) => e?.errors?.[0]?.code ?? e?.code;
const friendly = (e: Err) => {
  switch (firstCode(e)) {
    case "form_code_incorrect":
      return "That code isn't right. Check the email and try again.";
    case "verification_expired":
      return "That code has expired. Send a new one.";
    case "form_param_format_invalid":
    case "form_identifier_invalid":
      return "That doesn't look like an email address.";
    case "too_many_requests":
      return "Too many tries. Wait a minute and try again.";
    default:
      if (/too many/i.test(e?.errors?.[0]?.message ?? e?.message ?? ""))
        return "Too many codes were asked for. Wait about 10 minutes, or use Continue with Google.";
      return (
        e?.errors?.[0]?.longMessage ?? e?.longMessage ?? "Something went wrong. Please try again."
      );
  }
};

type ProtectCheck = { status: "pending"; token: string; sdkUrl: string; expiresAt?: number } | null;
type Checked = {
  protectCheck: ProtectCheck;
  submitProtectCheck: (p: { proofToken: string }) => Promise<{ error: unknown }>;
};

/**
 * Clerk Protect (bot check): when Clerk asks for it, run the check in `box` and hand back the proof,
 * as Clerk's own screens do. Usually invisible; a puzzle shows in `box` only if Clerk wants one.
 * A check can chain into another, hence the loop.
 */
async function passProtect(r: Checked, box: HTMLDivElement | null): Promise<Err> {
  for (let i = 0; i < 3 && r.protectCheck && box; i++) {
    const proofToken = await executeProtectCheck(r.protectCheck, box);
    const s = await r.submitProtectCheck({ proofToken });
    if (s.error) return s.error as Err;
  }
  return null;
}

export function EmailCode({ onBack }: { onBack: () => void }) {
  const { signIn } = useSignIn();
  const protectBox = useRef<HTMLDivElement>(null);
  const { signUp } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"in" | "up" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const navigate = async ({ decorateUrl }: { decorateUrl: (u: string) => string }) => {
    const url = decorateUrl("/home");
    if (url.startsWith("http")) window.location.href = url;
    else router.replace(url);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      // start clean: a half-finished attempt with an earlier email must not leak into this one
      await signIn.reset();
      await signUp.reset();
      let r = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
      if (!r.error && signIn.protectCheck) {
        const p = await passProtect(signIn as unknown as Checked, protectBox.current);
        if (p) return setError(friendly(p));
        r = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
      }
      if (!r.error) return setMode("in");
      if (firstCode(r.error as Err) !== "form_identifier_not_found")
        return setError(friendly(r.error as Err));
      // no account yet: start a sign-up with the same email
      const c = await signUp.create({ emailAddress: email.trim() });
      if (c.error) return setError(friendly(c.error as Err));
      const p = await passProtect(signUp as unknown as Checked, protectBox.current);
      if (p) return setError(friendly(p));
      const s = await signUp.verifications.sendEmailCode();
      if (s.error) return setError(friendly(s.error as Err));
      setMode("up");
    } catch {
      setError("We couldn't finish the security check. Refresh the page and try again.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "in") {
        const v = await signIn.emailCode.verifyCode({ code: code.trim() });
        if (v.error) return setError(friendly(v.error as Err));
        const f = await signIn.finalize({ navigate });
        if (f.error) setError(friendly(f.error as Err));
      } else {
        const v = await signUp.verifications.verifyEmailCode({ code: code.trim() });
        if (v.error) return setError(friendly(v.error as Err));
        if (signUp.status !== "complete")
          return setError("Email sign-up isn't switched on yet. Please use Google for now.");
        const f = await signUp.finalize({ navigate });
        if (f.error) setError(friendly(f.error as Err));
      }
    } finally {
      setBusy(false);
    }
  };

  const field =
    "h-14 w-full rounded-full border border-line bg-white px-5 text-[17px] text-ink outline-none focus:border-ink";
  const primary =
    "h-14 w-full rounded-full bg-ink text-[17px] font-semibold text-white hover:bg-ink-2 disabled:opacity-60";

  // The two forms carry different keys so React never reuses one's elements for the other: a
  // reused button turned the "Use a different email" click into a submit that re-sent the code.
  if (!mode)
    return (
      <form key="email" onSubmit={send} className="flex flex-col gap-3 text-left">
        <label htmlFor="auth-email" className="text-sm font-semibold">
          Email
        </label>
        <input
          id="auth-email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
          placeholder="you@example.com"
        />
        <div id="clerk-captcha" />
        <div ref={protectBox} />
        {error && (
          <p role="alert" className="text-sm text-crimson">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !email.includes("@")} className={primary}>
          {busy ? "Sending…" : "Email me a code"}
        </button>
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-semibold text-muted hover:text-ink"
        >
          ← Other ways
        </button>
      </form>
    );

  return (
    <form key="code" onSubmit={verify} className="flex flex-col gap-3 text-left">
      <p className="text-[15px] text-muted">
        We sent a 6-digit code to <strong className="text-ink">{email}</strong>. It may take a
        minute, and can land in spam.
      </p>
      <label htmlFor="auth-code" className="text-sm font-semibold">
        Code
      </label>
      <input
        id="auth-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        className={`${field} tracking-[0.4em]`}
        placeholder="••••••"
      />
      {error && (
        <p role="alert" className="text-sm text-crimson">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || code.length !== 6} className={primary}>
        {busy ? "Checking…" : "Continue"}
      </button>
      <button
        type="button"
        onClick={() => {
          void signIn.reset();
          void signUp.reset();
          setMode(null);
          setCode("");
          setError(null);
        }}
        className="text-sm font-semibold text-muted hover:text-ink"
      >
        Use a different email
      </button>
    </form>
  );
}
