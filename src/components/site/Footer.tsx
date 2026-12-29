import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper px-6 py-8 text-sm text-muted md:px-10">
      <nav
        aria-label="Footer"
        className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2"
      >
        <span className="font-semibold text-ink">Graticule</span>
        <Link href="/explore">Explore</Link>
        <Link href="/legal/terms">Terms</Link>
        <Link href="/legal/privacy">Privacy</Link>
        <Link href="/legal/guidelines">Community Guidelines</Link>
        <Link href="/legal/copyright">Copyright</Link>
        <a href="mailto:core@pestren.com">Help: core@pestren.com</a>
        <span className="ml-auto text-faint">A Pestren project</span>
      </nav>
    </footer>
  );
}
