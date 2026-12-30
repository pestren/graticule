import Image from "next/image";
import Link from "next/link";
import { Logo, Wordmark } from "@/components/site/Logo";

/**
 * Storyboard 08 layout for log in, join and the sign-up steps: the form on the left, a
 * then-and-now collage of the south bay on the right (hidden on small screens).
 */
export function AuthSplit({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid w-full flex-1 lg:min-h-[calc(100svh-1px)] lg:grid-cols-2">
      <main className="flex flex-col items-center bg-white px-6 pt-8 pb-10">
        <Link href="/" aria-label="Graticule home" className="rounded-full p-1">
          <Logo size={34} />
        </Link>
        <div className="flex w-full flex-1 flex-col items-center justify-center py-10">
          {children}
        </div>
        <Link href="/" className="text-ink no-underline" tabIndex={-1} aria-hidden="true">
          <Wordmark />
        </Link>
      </main>
      <aside
        aria-label="The south bay, 1961 and today"
        className="relative hidden overflow-hidden bg-[#efeeea] lg:block"
      >
        <div className="absolute inset-0 m-auto h-[78%] max-h-[720px] w-[82%] max-w-[620px]">
          <Image
            src="/seed/hist_00.jpg"
            alt="1961 USGS topographic map of Milpitas"
            width={640}
            height={640}
            priority
            className="absolute top-0 left-0 h-[58%] w-[56%] object-cover shadow-tile"
          />
          <Image
            src="/seed/ref_00.jpg"
            alt="The same area on OpenStreetMap today"
            width={480}
            height={480}
            className="absolute top-[9%] right-0 h-[38%] w-[40%] object-cover shadow-tile"
          />
          <Image
            src="/seed/ref_03.jpg"
            alt="Today's street map, closer in"
            width={400}
            height={400}
            className="absolute bottom-[4%] left-[6%] h-[30%] w-[30%] object-cover shadow-tile"
          />
          <Image
            src="/seed/orbit_00.jpg"
            alt="2024 aerial photo of the same ground"
            width={480}
            height={480}
            className="absolute right-[4%] bottom-0 h-[36%] w-[50%] object-cover shadow-tile"
          />
        </div>
        <p className="absolute bottom-8 left-8 text-[13px] leading-snug text-ink-2">
          The south bay, 1961 and today.
          <br />
          USGS topo, OpenStreetMap and NAIP aerial.
        </p>
      </aside>
    </div>
  );
}
