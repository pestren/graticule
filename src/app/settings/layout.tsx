import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { AppHeader, SearchBox } from "@/components/site/Header";
import { ToastProvider } from "@/components/ui";

const NAV = [{ href: "/settings/invites", label: "Invites" }];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppHeader search={<SearchBox />} actions={<UserButton />} />
      <div className="mx-auto flex max-w-[960px] gap-10 px-6 pt-6 pb-16">
        <nav aria-label="Settings" className="hidden w-44 shrink-0 md:block">
          <h2 className="mb-3 text-xs font-semibold tracking-wide text-faint uppercase">
            Settings
          </h2>
          <ul className="flex flex-col gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  className="block rounded-[10px] px-3 py-2 font-medium hover:bg-paper-2"
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </ToastProvider>
  );
}
