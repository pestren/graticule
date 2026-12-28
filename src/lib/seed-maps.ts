import type { GridMap } from "@/components/site/MapGrid";

/** Development seed maps (public/seed). Replaced by database rows once Neon is connected (TODO C7). */
export type MapType = "historic" | "orbit" | "planet" | "reference";

const groups: Array<{
  prefix: string;
  type: MapType;
  label: string;
  source: string;
  license: string;
}> = [
  {
    prefix: "hist",
    type: "historic",
    label: "USGS topo sheet",
    source: "https://ngmdb.usgs.gov/topoview/",
    license: "Public domain",
  },
  {
    prefix: "orbit",
    type: "orbit",
    label: "NAIP aerial photo",
    source: "https://naip-usdaonline.hub.arcgis.com/",
    license: "Public domain",
  },
  {
    prefix: "planet",
    type: "planet",
    label: "Sentinel-2 image",
    source: "https://dataspace.copernicus.eu/",
    license: "Copernicus open licence",
  },
  {
    prefix: "ref",
    type: "reference",
    label: "Street map",
    source: "https://www.openstreetmap.org/copyright",
    license: "ODbL",
  },
];

export type SeedMap = GridMap & { type: MapType; source: string; license: string };

const ordered: SeedMap[] = Array.from({ length: 10 }).flatMap((_, i) =>
  groups.map((g) => {
    const n = String(i).padStart(2, "0");
    // vary heights so the masonry grid looks like real uploads
    const h = [280, 340, 240, 300, 380][(i + g.prefix.length) % 5];
    return {
      slug: `${g.prefix}-${n}`,
      title: `${g.label}, Milpitas ${n}`,
      imageUrl: `/seed/${g.prefix}_${n}.jpg`,
      width: 280,
      height: h,
      type: g.type,
      source: g.source,
      license: g.license,
    };
  }),
);

/** A fixed shuffle so every page shows the same mix of types. */
export const seedMaps: SeedMap[] = ordered
  .map((m, i) => ({ m, k: (i * 7919) % ordered.length }))
  .sort((a, b) => a.k - b.k)
  .map(({ m }) => m);
