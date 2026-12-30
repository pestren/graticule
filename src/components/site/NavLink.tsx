"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/** A header tab. It works out for itself whether it's the current page, so the header can live
 * in a layout and stay put while only the page below it changes. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const path = usePathname();
  const active = path === href || path.startsWith(`${href}/`);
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
