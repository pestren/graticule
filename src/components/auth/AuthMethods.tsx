"use client";

import { useState } from "react";
import { EmailCode } from "./EmailCode";
import { GoogleButton } from "./GoogleButton";

/** Storyboard 08: "Continue with Google" or "Continue with email" (a code, never a password). */
export function AuthMethods() {
  const [email, setEmail] = useState(false);
  if (email) return <EmailCode onBack={() => setEmail(false)} />;
  return (
    <div className="flex flex-col gap-3">
      <GoogleButton />
      <button
        type="button"
        onClick={() => setEmail(true)}
        className="flex h-14 w-full items-center justify-center gap-3 rounded-full border border-line bg-white text-[17px] font-semibold text-ink hover:border-ink"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 7l9 6 9-6" />
          </g>
        </svg>
        Continue with email
      </button>
    </div>
  );
}
