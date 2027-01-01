import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export type GridMap = {
  id?: string;
  slug: string;
  title: string;
  imageUrl: string;
  width: number;
  height: number;
  aiAssisted?: boolean;
  /** Small line under the tile, e.g. "Historic · @mapfolk" (storyboard 02). */
  caption?: string;
  /** The poster; when the caption ends in "@handle", that part links to their profile (new tab). */
  handle?: string;
  year?: string;
};

function Caption({ text, handle }: { text: string; handle?: string }) {
  const tail = handle ? `@${handle}` : "";
  if (!tail || !text.endsWith(tail)) return <span className="truncate">{text}</span>;
  return (
    <span className="truncate">
      {text.slice(0, -tail.length)}
      <Link
        href={`/u/${handle}`}
        target="_blank"
        rel="noopener"
        title={`Open @${handle}'s profile in a new tab`}
        className="text-faint no-underline hover:text-ink hover:underline"
      >
        {tail}
      </Link>
    </span>
  );
}

/** Masonry grid using CSS columns: reading order goes down each column, which keeps keyboard order predictable. */
export function MapGrid({
  maps,
  blurAi = false,
  className,
  after,
}: {
  maps: GridMap[];
  blurAi?: boolean;
  className?: string;
  /** Extra tile at the end, such as "Join to see more". */
  after?: ReactNode;
}) {
  return (
    <ul
      className={cx("map-grid columns-2 gap-5 sm:columns-3 lg:columns-4 xl:columns-5", className)}
    >
      {maps.map((m) => {
        const blurred = blurAi && m.aiAssisted;
        return (
          <li key={m.slug} className="mb-5 break-inside-avoid">
            <Link
              href={`/m/${m.slug}`}
              className="group relative block overflow-hidden rounded-[4px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- images are already resized by the CDN */}
              <img
                src={m.imageUrl}
                alt={m.title}
                width={m.width}
                height={m.height}
                loading="lazy"
                style={{ aspectRatio: `${m.width} / ${m.height}` }}
                className={cx(
                  "block w-full object-cover transition-[filter]",
                  blurred && "blur-[14px]",
                )}
              />
              {m.aiAssisted && (
                <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold">
                  {blurred ? "AI-assisted · tap to view" : "AI-assisted"}
                </span>
              )}
            </Link>
            {m.caption && (
              <div className="flex items-center justify-between gap-2 pt-2 text-[13px] text-faint">
                <Caption text={m.caption} handle={m.handle} />
                {m.year && <span className="font-mono">{m.year}</span>}
              </div>
            )}
          </li>
        );
      })}
      {after && <li className="mb-5 break-inside-avoid">{after}</li>}
    </ul>
  );
}
