import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import { Logo, Wordmark } from "./Logo";

export type HeaderTab = "for-you" | "following" | "explore" | "channels";

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "text-[17px] font-medium no-underline",
        active ? "text-ink" : "text-faint hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}

/** Header for visitors who aren't signed in (landing, Explore, map pages). */
export function PublicHeader({ active, overlay }: { active?: HeaderTab; overlay?: boolean }) {
  return (
    <header
      className={cx(
        "relative z-40 flex items-center justify-between gap-4 px-6 py-5 md:px-10",
        overlay && "bg-transparent",
      )}
    >
      <nav aria-label="Main" className="flex flex-1 items-center gap-6">
        <Link href="/" aria-label="Graticule home" className="text-ink">
          <Logo />
        </Link>
        <NavLink href="/explore" active={active === "explore"}>
          Explore
        </NavLink>
        <span className="hidden sm:inline">
          <NavLink href="/channels" active={active === "channels"}>
            Channels
          </NavLink>
        </span>
      </nav>
      <Link href="/" className="hidden text-ink no-underline md:block">
        <Wordmark />
      </Link>
      <div className="flex flex-1 items-center justify-end gap-3">
        <Link
          href="/sign-in"
          className="px-3 text-[17px] font-medium whitespace-nowrap text-faint no-underline hover:text-ink"
        >
          Log in
        </Link>
        <Link
          href="/join"
          className="rounded-full bg-ink px-5 py-3 text-[17px] font-semibold whitespace-nowrap text-white no-underline hover:bg-ink-2 sm:px-6 sm:py-3.5"
        >
          Join
        </Link>
      </div>
    </header>
  );
}

/** Header for signed-in people. `search` and `actions` are slots so pages can pass their own search scope and menus. */
export function AppHeader({
  active,
  search,
  actions,
}: {
  active?: HeaderTab;
  search?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="relative z-40 flex flex-wrap items-center gap-6 px-6 py-5 md:px-8">
      <nav aria-label="Main" className="flex items-center gap-6">
        <Link href="/home" aria-label="Graticule home" className="text-ink">
          <Logo />
        </Link>
        <NavLink href="/home" active={active === "for-you"}>
          For You
        </NavLink>
        <NavLink href="/following" active={active === "following"}>
          Following
        </NavLink>
        <NavLink href="/explore" active={active === "explore"}>
          Explore
        </NavLink>
        <NavLink href="/channels" active={active === "channels"}>
          Channels
        </NavLink>
      </nav>
      <div className="min-w-[260px] flex-1">{search}</div>
      <div className="flex items-center gap-3">{actions}</div>
    </header>
  );
}

export function SearchBox({
  placeholder = "Try ‘1950s Sanborn fire maps’",
  defaultValue,
}: {
  placeholder?: string;
  defaultValue?: string;
}) {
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
        id="q"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="h-full flex-1 bg-transparent text-base outline-none placeholder:text-faint"
      />
    </form>
  );
}
