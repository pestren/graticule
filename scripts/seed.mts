/**
 * Development seed (TODO C7): a curator account, the 40 sample maps from public/seed with real
 * sources, and 6 public collections. Safe to run twice (it skips if the curator exists).
 * Run against the dev branch: npm run db:seed
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activity, collections, maps, mapSources, saves, users } from "@/db/schema";
import { foldHandle } from "@/lib/handles";
import { newId } from "@/lib/ids";
import type { MapType } from "@/lib/map-types";
import { slugify } from "@/lib/slug";

const db = getDb();
const CURATOR = "seed_mapguy";

const sets: Array<{
  prefix: string;
  type: MapType;
  title: (n: number) => string;
  desc: string;
  url: string;
  maker: string;
  license: string;
  years?: [number, number];
}> = [
  {
    prefix: "hist",
    type: "historic",
    title: (n) =>
      [
        "Milpitas quadrangle, 1961",
        "Agnews State Hospital, 1961",
        "Coyote Creek bend, 1961",
        "Rincon de los Esteros",
        "Alviso salt flats, 1961",
        "Calaveras Road, 1961",
        "Wells and orchards, 1961",
        "Penitencia Creek, 1961",
        "Landing Road, 1961",
        "Milpitas town grid, 1961",
      ][n],
    desc: "Crop of the USGS 1:24,000 Milpitas quadrangle. Orchards, the old state hospital and the creeks before the freeways.",
    url: "https://ngmdb.usgs.gov/topoview/",
    maker: "U.S. Geological Survey",
    license: "public_domain",
    years: [1961, 1961],
  },
  {
    prefix: "orbit",
    type: "orbit",
    title: (n) =>
      [
        "Milpitas from above, 2024",
        "The Great Mall roofs",
        "McCarthy Ranch, aerial",
        "Warehouses on the old marsh",
        "Apartment blocks by Coyote Creek",
        "Interchange at 237 and 880",
        "Parking lots and solar",
        "Business park, aerial",
        "Creek trail from the air",
        "North Milpitas, aerial",
      ][n],
    desc: "USDA NAIP aerial photo, 60 cm per pixel, summer 2024.",
    url: "https://naip-usdaonline.hub.arcgis.com/",
    maker: "USDA Farm Production and Conservation",
    license: "public_domain",
    years: [2024, 2024],
  },
  {
    prefix: "planet",
    type: "planet",
    title: (n) =>
      [
        "Salt ponds in true colour",
        "Alviso marsh channels",
        "Green ponds, south bay",
        "Coyote Creek mouth",
        "Bay edge mudflats",
        "Restored marsh, 2024",
        "Pond A16 from orbit",
        "Algae colours, south bay",
        "Tidal sloughs",
        "The bay at low tide",
      ][n],
    desc: "Sentinel-2 L2A true-colour crop, 10 m per pixel. Contains modified Copernicus Sentinel data 2024.",
    url: "https://dataspace.copernicus.eu/",
    maker: "European Space Agency (Copernicus)",
    license: "cc_by",
    years: [2024, 2024],
  },
  {
    prefix: "ref",
    type: "professional",
    title: (n) =>
      [
        "Milpitas street map",
        "Great Mall area streets",
        "Coyote Creek trail map",
        "Business parks, north Milpitas",
        "Interchange detail",
        "Downtown Milpitas streets",
        "Bay trail and marsh",
        "Industrial streets by 880",
        "Residential grid, east side",
        "Milpitas and the bay",
      ][n],
    desc: "OpenStreetMap standard style. © OpenStreetMap contributors.",
    url: "https://www.openstreetmap.org/copyright",
    maker: "OpenStreetMap contributors",
    license: "cc_by",
  },
];

const [exists] = await db
  .select({ id: users.id })
  .from(users)
  .where(eq(users.clerkUserId, CURATOR));
if (exists) {
  console.log("Seed already present; nothing to do.");
  process.exit(0);
}

const curatorId = newId();
await db.insert(users).values({
  id: curatorId,
  clerkUserId: CURATOR,
  handle: "mapguy",
  handleFold: foldHandle("mapguy"),
  displayName: "Map Guy",
  bio: "South Bay maps, then and now.",
  karma: 240,
  level: "contributor",
  interests: ["historic", "orbit", "planet"],
  onboardingStep: 6,
  createdAt: new Date(Date.now() - 90 * 864e5),
});

const heights = [280, 340, 240, 300, 380, 320, 260, 360, 290, 310];
const mapIds: Record<string, string[]> = {};
let minute = 0;
for (let n = 0; n < 10; n++) {
  for (const s of sets) {
    const id = newId();
    const nn = String(n).padStart(2, "0");
    const title = s.title(n);
    (mapIds[s.prefix] ??= []).push(id);
    await db.insert(maps).values({
      id,
      slug: slugify(title),
      ownerId: curatorId,
      kind: "image",
      type: s.type,
      title,
      description: s.desc,
      mediaKey: `seed/${s.prefix}_${nn}.jpg`,
      originalKey: `seed/${s.prefix}_${nn}.jpg`,
      width: 280,
      height: heights[(n + s.prefix.length) % heights.length],
      mime: "image/jpeg",
      bbox: "SRID=4326;POLYGON((-121.95 37.40,-121.85 37.40,-121.85 37.47,-121.95 37.47,-121.95 37.40))",
      mapDate: s.years ? `[${s.years[0]}-01-01,${s.years[1]}-12-31]` : null,
      saveCount: (n * 7 + s.prefix.length * 3) % 40,
      createdAt: new Date(Date.now() - (minute += 37) * 60_000),
    });
    await db
      .insert(mapSources)
      .values({ mapId: id, origin: "found", sourceUrl: s.url, maker: s.maker, license: s.license });
    await db.update(maps).set({ status: "ready" }).where(eq(maps.id, id));
    await db
      .insert(activity)
      .values({ id: newId(), actorId: curatorId, verb: "posted", mapId: id });
  }
}

const cols: Array<{ name: string; description: string; pick: string[] }> = [
  {
    name: "South Bay, 1961",
    description: "Topo sheets from before the freeways.",
    pick: mapIds.hist.slice(0, 6),
  },
  {
    name: "Salt ponds from orbit",
    description: "The colours of the south bay ponds.",
    pick: mapIds.planet.slice(0, 6),
  },
  {
    name: "Milpitas streets",
    description: "Street maps for getting around.",
    pick: mapIds.ref.slice(0, 5),
  },
  {
    name: "Roofs and lots",
    description: "What the orchards became.",
    pick: mapIds.orbit.slice(0, 6),
  },
  {
    name: "Then and now",
    description: "Same ground, 1961 and 2024.",
    pick: [...mapIds.hist.slice(4, 8), ...mapIds.orbit.slice(4, 8)],
  },
  {
    name: "Marsh lines",
    description: "Creeks and sloughs, mapped and seen.",
    pick: [...mapIds.planet.slice(5, 9), ...mapIds.hist.slice(2, 4)],
  },
];
await db.insert(collections).values({
  id: newId(),
  slug: slugify("Profile"),
  ownerId: curatorId,
  name: "Profile",
  isProfile: true,
});
for (const c of cols) {
  const id = newId();
  await db.insert(collections).values({
    id,
    slug: slugify(c.name),
    ownerId: curatorId,
    name: c.name,
    description: c.description,
    itemCount: c.pick.length,
    followerCount: c.pick.length * 3,
  });
  await db
    .insert(saves)
    .values(c.pick.map((mapId) => ({ collectionId: id, mapId, userId: curatorId })));
}

const res = (await db.execute(
  sql`select count(*)::int as n from maps where status = 'ready'`,
)) as unknown as { rows: Array<{ n: number }> };
console.log(`Seeded @mapguy, ${res.rows[0].n} ready maps and ${cols.length} collections.`);
process.exit(0);
