"use client";

import { useEffect, useState } from "react";

/**
 * Tiny same-page broadcast so a number elsewhere on the screen changes the moment an action
 * happens (Save → "Saved by", Follow → follower count), instead of after a server round trip.
 * The server render that follows (router.refresh) then confirms the real value.
 */
type Msg = { key: string; set?: unknown; add?: number };
const EVENT = "graticule:live";

export function publish(key: string, change: { set?: unknown; add?: number }) {
  window.dispatchEvent(new CustomEvent<Msg>(EVENT, { detail: { key, ...change } }));
}

export function useLive<T>(key: string, initial: T): T {
  const [v, setV] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    // a fresh server value arrived (refresh): take it
    setSeen(initial);
    setV(initial);
  }
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<Msg>).detail;
      if (m.key !== key) return;
      if ("set" in m) setV(m.set as T);
      else if (typeof m.add === "number")
        setV((x) => Math.max(0, (x as unknown as number) + m.add!) as unknown as T);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [key]);
  return v;
}

/** A number that follows publish(key, { add }) at once; with `one`/`many`, its word too ("1 Follower"). */
export function LiveNumber({
  k,
  initial,
  one,
  many,
}: {
  k: string;
  initial: number;
  one?: string;
  many?: string;
}) {
  const n = useLive(k, initial);
  if (!one) return <>{n}</>;
  return (
    <>
      <b>{n}</b> {n === 1 ? one : (many ?? `${one}s`)}
    </>
  );
}
