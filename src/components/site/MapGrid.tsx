import Link from "next/link";
import { cx } from "@/components/ui";

export type GridMap = {
  slug: string;
  title: string;
  imageUrl: string;
  width: number;
  height: number;
  aiAssisted?: boolean;
};

/** Masonry grid using CSS columns: reading order goes down each column, which keeps keyboard order predictable. */
export function MapGrid({
  maps,
  blurAi = false,
  className,
}: {
  maps: GridMap[];
  blurAi?: boolean;
  className?: string;
}) {
  return (
    <ul className={cx("columns-2 gap-5 sm:columns-3 lg:columns-4 xl:columns-5", className)}>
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
          </li>
        );
      })}
    </ul>
  );
}
