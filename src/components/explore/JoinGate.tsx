"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui";

/**
 * Signed-out visitors can look but not open maps: a click on any map tile opens this Join / Log in
 * prompt instead (PRODUCT_RULES "Signed-out visitors").
 */
export function JoinGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest("a[href^='/m/']");
        if (!a) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(true);
      }}
    >
      {children}
      <Dialog open={open} onClose={() => setOpen(false)} title="Join to see this map">
        <JoinPrompt />
      </Dialog>
    </div>
  );
}

export function JoinPrompt({ heading = "Join to see this map" }: { heading?: string }) {
  return (
    <div className="text-center">
      <h2 className="text-[26px] font-bold tracking-[-0.02em]">{heading}</h2>
      <p className="mt-2 mb-6 text-[15px] text-muted">
        Graticule is invite-only for now. Members can open every map, its source and comments, and
        save maps to collections.
      </p>
      <div className="flex flex-col gap-3">
        <Link
          href="/join"
          className="flex h-14 items-center justify-center rounded-full bg-ink text-[17px] font-semibold text-white no-underline hover:bg-ink-2"
        >
          Join Graticule
        </Link>
        <Link
          href="/sign-in"
          className="flex h-14 items-center justify-center rounded-full border border-line text-[17px] font-semibold text-ink no-underline hover:border-ink"
        >
          Log in
        </Link>
      </div>
    </div>
  );
}

/** The tile after the first 20 maps for signed-out visitors. */
export function JoinMoreCard() {
  return (
    <div className="flex aspect-[4/5] flex-col items-center justify-center gap-4 rounded-[4px] bg-paper-2 p-6 text-center">
      <p className="text-[22px] leading-tight font-bold tracking-[-0.01em]">
        Join to see more maps
      </p>
      <p className="text-sm text-muted">Thousands more, every type of map.</p>
      <Link
        href="/join"
        className="rounded-full bg-ink px-6 py-3 text-[16px] font-semibold text-white no-underline hover:bg-ink-2"
      >
        Join Graticule
      </Link>
      <Link href="/sign-in" className="text-sm font-semibold text-ink">
        Log in
      </Link>
    </div>
  );
}
