"use client";

import { useEffect, useRef, useState } from "react";
import { MapGrid, type GridMap } from "@/components/site/MapGrid";
import { loadMoreMaps } from "@/app/(app)/explore/actions";

/** Explore's masonry with infinite scroll: fetches the next 30 when the sentinel comes into view. */
export function MoreMaps({
  initial,
  next: firstNext,
  type,
  topic = null,
  blurAi,
}: {
  initial: GridMap[];
  next: string | null;
  type: string | null;
  topic?: string | null;
  blurAi: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [next, setNext] = useState(firstNext);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next) return;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e?.isIntersecting || busy.current) return;
        busy.current = true;
        setLoading(true);
        try {
          const page = await loadMoreMaps(type, next, topic);
          setItems((cur) => {
            const seen = new Set(cur.map((m) => m.slug));
            return [...cur, ...page.items.filter((m) => !seen.has(m.slug))];
          });
          setNext(page.next);
        } finally {
          busy.current = false;
          setLoading(false);
        }
      },
      { rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [next, type, topic]);

  return (
    <>
      <MapGrid maps={items} blurAi={blurAi} />
      <div ref={sentinel} aria-hidden="true" className="h-px" />
      {loading && <p className="py-6 text-center text-sm text-faint">Loading more maps…</p>}
      {!next && items.length > 0 && (
        <p className="py-8 text-center text-sm text-faint">You&apos;ve seen every map here.</p>
      )}
    </>
  );
}
