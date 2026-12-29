import Link from "next/link";
import { Headline, type HeadlineSet } from "@/components/landing/Headline";
import { Spiral } from "@/components/landing/Spiral";
import { PublicHeader } from "@/components/site/Header";
import { SiteFooter } from "@/components/site/Footer";

/** Static landing (E1–E4). Signed-in visitors are sent to For You by proxy.ts before this renders. */
const seed = (p: string, n: number) => `/seed/${p}_${String(n).padStart(2, "0")}.jpg`;

// one fixed mix of every type (all 12); it never changes while the headline cycles.
// Tiles are at most ~160px, so they load a 256px copy from the image optimizer, not the original.
const small = (src: string) => `/_next/image?url=${encodeURIComponent(src)}&w=256&q=75`;
const EXTRA = [
  "3d_00",
  "ai_00",
  "animal_00",
  "art_00",
  "farm_00",
  "illu_01",
  "niche_00",
  "state_00",
  "3d_01",
  "ai_01",
  "animal_01",
  "art_01",
  "farm_01",
  "illu_02",
  "niche_01",
  "state_01",
].map((f) => `/seed/${f}.jpg`);
const CORE = Array.from({ length: 36 }, (_, k) =>
  seed(["hist", "orbit", "planet", "ref"][k % 4], Math.floor(k / 4) % 10),
);
// interleave so every stretch of the spiral shows a mix
const POOL = CORE.flatMap((c, k) =>
  k % 2 === 1 && EXTRA[(k - 1) / 2] ? [c, EXTRA[(k - 1) / 2]] : [c],
).map(small);

const SETS: HeadlineSet[] = [
  {
    word: "map reference",
    q: "street maps of Tokyo",
    alt: "Street map",
    pair: [seed("ref", 0), seed("ref", 3)],
  },
  {
    word: "dream map",
    q: "fantasy and collage maps",
    alt: "Colourful salt ponds from orbit",
    pair: [seed("planet", 2), seed("planet", 7)],
  },
  {
    word: "map style",
    q: "hand-drawn topo styles",
    alt: "1961 topographic map",
    pair: [seed("hist", 0), seed("hist", 3)],
  },
  {
    word: "GIS layer",
    q: "Sentinel-2 land cover",
    alt: "Satellite image",
    pair: [seed("planet", 0), seed("planet", 4)],
  },
  {
    word: "site basemap",
    q: "parcel and cadastre maps",
    alt: "Aerial photo",
    pair: [seed("orbit", 0), seed("orbit", 3)],
  },
];

export default function Landing() {
  return (
    <>
      <div className="relative h-[100svh] min-h-[720px] overflow-hidden bg-paper">
        <Spiral images={POOL} />
        <div className="relative z-50">
          <PublicHeader overlay />
        </div>
        <main className="relative z-50 flex flex-col items-center gap-8 px-6 pt-[14vh] text-center sm:gap-[34px]">
          <Headline sets={SETS} />
          <Link
            href="/join"
            className="rounded-full bg-ink px-[34px] py-5 text-[18px] font-semibold text-white no-underline hover:bg-ink-2"
          >
            Join Graticule for free
          </Link>
          <p className="text-sm text-muted">
            Invite-only for now.{" "}
            <Link href="/explore" className="font-semibold text-ink">
              Browse maps
            </Link>{" "}
            without an account.
          </p>
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
