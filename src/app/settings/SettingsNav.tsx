"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

const NAV = [
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/account", label: "Account" },
  { href: "/settings/feed", label: "Feed & AI maps" },
  { href: "/settings/invites", label: "Invites" },
];

export function SettingsNav() {
  const path = usePathname();
  return (
    <nav aria-label="Settings" className="shrink-0 md:w-44">
      <h2 className="mb-3 text-xs font-semibold tracking-wide text-faint uppercase">Settings</h2>
      <ul className="flex gap-1 overflow-x-auto md:flex-col">
        {NAV.map((n) => (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={path === n.href ? "page" : undefined}
              className={cx(
                "block rounded-[10px] px-3 py-2 font-medium whitespace-nowrap no-underline",
                path === n.href ? "bg-paper-2 text-ink" : "hover:bg-paper",
              )}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
