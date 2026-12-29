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
        "text-[16px] font-medium whitespace-nowrap no-underline md:text-[17px]",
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
    // Phones: logo + buttons on the first row, the tabs (scrolling sideways if needed) on the
    // second, search on the third. From laptop width (1024) up it's one row as in the storyboard.
    <header className="relative z-40 flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 md:px-8 lg:py-5">
      <Link href="/home" aria-label="Graticule home" className="order-1 shrink-0 text-ink">
        <Logo />
      </Link>
      <nav
        aria-label="Main"
        className="no-scrollbar order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-5 overflow-x-auto px-4 md:-mx-8 md:w-[calc(100%+4rem)] md:px-8 lg:order-2 lg:mx-0 lg:w-auto lg:gap-6 lg:overflow-visible lg:px-0"
      >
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
      <div className="order-4 w-full lg:order-3 lg:w-auto lg:min-w-[260px] lg:flex-1">{search}</div>
      <div className="order-2 ml-auto flex items-center gap-2 lg:order-4 lg:ml-0 lg:gap-3">
        {actions}
      </div>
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
