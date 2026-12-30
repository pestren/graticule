"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** The header search. It shows the current query on /search, and stays in the layout between pages. */
export function SearchBox({
  placeholder = "Try ‘1950s Sanborn fire maps’",
}: {
  placeholder?: string;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const q = path === "/search" ? (params.get("q") ?? "") : "";
  return (
    <form
      action="/search"
      role="search"
      className="flex h-[54px] items-center gap-3 rounded-full border border-line-2 bg-paper px-5"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <g fill="none" stroke="#6B6A66" strokeWidth="2">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </g>
      </svg>
      <label htmlFor="q" className="sr-only">
        Search maps
      </label>
      <input
        key={q}
        id="q"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        className="h-full flex-1 bg-transparent text-base outline-none placeholder:text-faint"
      />
    </form>
  );
}
