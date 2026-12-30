import Image from "next/image";
import Link from "next/link";
import { Logo, Wordmark } from "@/components/site/Logo";

type Pic = { src: string; alt: string; cls: string };
type Scene = { caption: string; credit: string; frame: string; pics: Pic[] };

const shadow = "absolute object-cover shadow-tile";

/**
 * One collage per sign-up step, each laid out differently (storyboard 08 + the Cosmos reference):
 * scattered, stacked tall, a wide strip, a grid, a big-and-small pair.
 */
const SCENES: Scene[] = [
  {
    caption: "The south bay, 1961 and today.",
    credit: "USGS topo, OpenStreetMap and NAIP aerial",
    frame: "h-[78%] max-h-[720px] w-[82%] max-w-[620px]",
    pics: [
      {
        src: "/seed/hist_00.jpg",
        alt: "1961 USGS topographic map of Milpitas",
        cls: "top-0 left-0 h-[58%] w-[56%]",
      },
      {
        src: "/seed/ref_00.jpg",
        alt: "The same area on OpenStreetMap today",
        cls: "top-[9%] right-0 h-[38%] w-[40%]",
      },
      {
        src: "/seed/ref_03.jpg",
        alt: "Today's street map, closer in",
        cls: "bottom-[4%] left-[6%] h-[30%] w-[30%]",
      },
      {
        src: "/seed/orbit_00.jpg",
        alt: "2024 aerial photo of the same ground",
        cls: "right-[4%] bottom-0 h-[36%] w-[50%]",
      },
    ],
  },
  {
    caption: "Old sheets that still hold up.",
    credit: "Curated by @ogmapfolk",
    frame: "h-[86%] max-h-[820px] w-[70%] max-w-[520px]",
    pics: [
      {
        src: "/seed/hist_02.jpg",
        alt: "Historic topographic sheet",
        cls: "top-0 left-[22%] h-[22%] w-[56%]",
      },
      {
        src: "/seed/hist_05.jpg",
        alt: "Historic topographic sheet, wider",
        cls: "top-[25%] left-0 h-[48%] w-full",
      },
      {
        src: "/seed/hist_08.jpg",
        alt: "Historic topographic sheet, detail",
        cls: "bottom-0 left-[30%] h-[24%] w-[40%]",
      },
    ],
  },
  {
    caption: "The bay from above, 2024.",
    credit: "Curated by @ogmapfolk",
    frame: "h-[56%] max-h-[480px] w-[88%] max-w-[700px]",
    pics: [
      {
        src: "/seed/orbit_03.jpg",
        alt: "Aerial photo of housing and roads",
        cls: "top-[12%] left-0 h-[70%] w-[30%]",
      },
      {
        src: "/seed/orbit_05.jpg",
        alt: "Aerial photo of the shoreline",
        cls: "top-0 left-[33%] h-full w-[38%]",
      },
      {
        src: "/seed/planet_02.jpg",
        alt: "Satellite image of the same area",
        cls: "right-0 bottom-[8%] h-[64%] w-[26%]",
      },
    ],
  },
  {
    caption: "Every kind of map.",
    credit: "Curated by @ogmapfolk",
    frame: "h-[70%] max-h-[640px] w-[76%] max-w-[600px]",
    pics: [
      { src: "/seed/art_00.jpg", alt: "Hand-drawn art map", cls: "top-0 left-0 h-[48%] w-[48%]" },
      { src: "/seed/3d_00.jpg", alt: "Shaded relief map", cls: "top-0 right-0 h-[48%] w-[48%]" },
      {
        src: "/seed/animal_00.jpg",
        alt: "Wildlife range map",
        cls: "bottom-0 left-0 h-[48%] w-[48%]",
      },
      { src: "/seed/state_00.jpg", alt: "State map", cls: "right-0 bottom-0 h-[48%] w-[48%]" },
    ],
  },
  {
    caption: "Land cover, read by machine.",
    credit: "ESA WorldCover · Curated by @ogmapfolk",
    frame: "h-[74%] max-h-[700px] w-[80%] max-w-[620px]",
    pics: [
      {
        src: "/seed/ai_00.jpg",
        alt: "Machine-learning land cover map",
        cls: "top-0 left-0 h-[72%] w-[66%]",
      },
      {
        src: "/seed/planet_04.jpg",
        alt: "Satellite image the land cover came from",
        cls: "right-0 bottom-0 h-[44%] w-[44%]",
      },
    ],
  },
];

/**
 * Storyboard 08 layout for log in, join and the sign-up steps: the form on the left, a collage on
 * the right that changes with each step (hidden on small screens). `step` is 1–5.
 */
export function AuthSplit({ step = 1, children }: { step?: number; children: React.ReactNode }) {
  const scene = SCENES[Math.min(Math.max(step, 1), SCENES.length) - 1];
  return (
    <div className="grid w-full flex-1 lg:grid-cols-2">
      <main className="flex flex-col items-center bg-white px-6 pt-8 pb-10">
        <Link
          href="/"
          aria-label="Graticule home"
          className="flex items-center gap-2.5 text-ink no-underline"
        >
          <Logo size={32} />
          <Wordmark />
        </Link>
        <div className="flex w-full flex-1 flex-col items-center justify-center py-10">
          {children}
        </div>
      </main>
      <aside
        aria-label={scene.caption}
        className="relative hidden overflow-hidden bg-[#efeeea] lg:block"
      >
        <div
          key={step}
          className={`absolute inset-x-0 top-0 bottom-24 m-auto animate-[fadein_.5s_ease] ${scene.frame}`}
        >
          {scene.pics.map((p, i) => (
            <Image
              key={p.src}
              src={p.src}
              alt={p.alt}
              width={640}
              height={640}
              priority={i === 0}
              className={`${shadow} ${p.cls}`}
            />
          ))}
        </div>
        <p className="absolute bottom-8 left-8 text-[13px] leading-snug text-ink-2">
          {scene.caption}
          <br />
          {scene.credit}
        </p>
      </aside>
    </div>
  );
}
