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
import { suggestTopics } from "@/lib/topics";

const db = getDb();
const CURATOR = "seed_mapfolk";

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

/** 2–3 real, openly licensed maps for each of the other map types (sources checked on Wikimedia Commons / ESA). */
const C = "https://commons.wikimedia.org/wiki/File:";
const extras: Array<{
  file: string;
  type: MapType;
  title: string;
  desc: string;
  url: string;
  maker: string;
  license: "public_domain" | "cc_by";
  w: number;
  h: number;
  years?: [number, number];
  ai?: boolean;
}> = [
  {
    file: "3d_00.jpg",
    type: "3d",
    title: "Mount Everest from the west-northwest",
    desc: "Shaded relief panorama of Everest and its neighbours, painted from elevation data.",
    url: `${C}Everest-3D-Map-Type-EN.jpg`,
    maker: "Tom Patterson",
    license: "public_domain",
    w: 1000,
    h: 750,
  },
  {
    file: "3d_01.jpg",
    type: "3d",
    title: "Malaspina Glacier panorama",
    desc: "Oblique 3D view of the Malaspina Glacier, Alaska, from US National Park Service relief data.",
    url: `${C}Malaspina-panorama-no-type.jpg`,
    maker: "Tom Patterson, US National Park Service",
    license: "public_domain",
    w: 1000,
    h: 547,
  },
  {
    file: "ai_00.jpg",
    type: "ai_assisted",
    ai: true,
    title: "South Bay land cover, machine-classified",
    desc: "ESA WorldCover 2021: every 10 m pixel labelled by a machine-learning model from Sentinel-1 and -2. Red is built-up, yellow grassland, blue water.",
    url: "https://esa-worldcover.org/",
    maker: "ESA WorldCover consortium",
    license: "cc_by",
    w: 1000,
    h: 643,
    years: [2021, 2021],
  },
  {
    file: "ai_01.jpg",
    type: "ai_assisted",
    ai: true,
    title: "San Francisco land cover, machine-classified",
    desc: "ESA WorldCover 2021 classes over San Francisco, from a machine-learning model on Sentinel imagery.",
    url: "https://esa-worldcover.org/",
    maker: "ESA WorldCover consortium",
    license: "cc_by",
    w: 1000,
    h: 560,
    years: [2021, 2021],
  },
  {
    file: "ai_02.jpg",
    type: "ai_assisted",
    ai: true,
    title: "Fresno farmland, machine-classified",
    desc: "Fields around Fresno as ESA WorldCover 2021 sees them: cropland, trees and towns, labelled by a model.",
    url: "https://esa-worldcover.org/",
    maker: "ESA WorldCover consortium",
    license: "cc_by",
    w: 1000,
    h: 666,
    years: [2021, 2021],
  },
  {
    file: "animal_00.jpg",
    type: "animal",
    title: "Black Warrior waterdog range",
    desc: "Current range of Anaxyrus williamsi from US Fish and Wildlife Service data.",
    url: `${C}Anaxyrus_williamsi_current_range_FWS.png`,
    maker: "Tokagelizard, after US Fish and Wildlife Service",
    license: "public_domain",
    w: 976,
    h: 1000,
  },
  {
    file: "animal_01.jpg",
    type: "animal",
    title: "Ovate clubshell mussel range",
    desc: "Where the ovate clubshell (Pleurobema perovatum) still lives, in Alabama and Mississippi rivers.",
    url: `${C}Ovate_clubshell_pleurobema_perovatum_range_map.png`,
    maker: "Tokagelizard",
    license: "public_domain",
    w: 1000,
    h: 876,
  },
  {
    file: "animal_02.jpg",
    type: "animal",
    title: "Shinyrayed pocketbook range",
    desc: "Range map of the freshwater mussel Hamiota subangulata in Georgia, Alabama and Florida.",
    url: `${C}Range-map-of-hamiota-subangulata.png`,
    maker: "Tokagelizard",
    license: "public_domain",
    w: 857,
    h: 814,
  },
  {
    file: "art_00.jpg",
    type: "artisanal",
    title: "The Forty Isles, 1924",
    desc: "A hand-drawn fantasy pictorial map from 1924: forty islands, wrecks and treasure.",
    url: `${C}1924_fantasy_pictorial_map_-_The_Forty_Isles.jpg`,
    maker: "Gilbert Anthony Pownall",
    license: "public_domain",
    w: 779,
    h: 1000,
    years: [1924, 1924],
  },
  {
    file: "art_01.jpg",
    type: "artisanal",
    title: "Picture map of the Baltic Sea, 1856",
    desc: "Engraved picture map from The Illustrated London News, ships and harbours drawn in.",
    url: `${C}1856_Picture_Map_of_the_Baltic_Sea_from_Schaufenster_Kartensammlung_Gottfried_Wilhelm_Leibniz_Bibliothek.jpg`,
    maker: "The Illustrated London News",
    license: "public_domain",
    w: 1000,
    h: 763,
    years: [1856, 1856],
  },
  {
    file: "art_02.jpg",
    type: "artisanal",
    title: "Pirate Island, 1924",
    desc: "Once the haunt of Sir Roger Grim: a hand-lettered treasure map.",
    url: `${C}1924_fantasy_pictorial_map_-_Pirate_Island.jpg`,
    maker: "Gilbert Anthony Pownall",
    license: "public_domain",
    w: 760,
    h: 1000,
    years: [1924, 1924],
  },
  {
    file: "farm_00.jpg",
    type: "farm",
    title: "Redenhall Farm, Norfolk",
    desc: "An estate surveyor's hand-drawn map of the fields of Redenhall or Clyntegate Farm, with field names and acres.",
    url: `${C}Isaac_Johnson_-_A_Map_of_Redenhall_Farm_or_Clyntegate_Farm_-_B1975.2.719_-_Yale_Center_for_British_Art.jpg`,
    maker: "Isaac Johnson (Yale Center for British Art)",
    license: "public_domain",
    w: 1000,
    h: 655,
  },
  {
    file: "farm_01.jpg",
    type: "farm",
    title: "Central Experimental Farm, Ottawa",
    desc: "Visitor map of the gardens, arboretum and museum at Ottawa's Central Experimental Farm.",
    url: `${C}Map_of_Farm_Attractions.jpg`,
    maker: "Wikimedia Commons contributor",
    license: "public_domain",
    w: 855,
    h: 772,
  },
  {
    file: "illu_01.jpg",
    type: "illustration",
    title: "Pictorial map of San Francisco, 1943",
    desc: "Delkin's illustrated wartime map of San Francisco, with a street index.",
    url: `${C}1943_Delkin_Pictorial_Map_of_San_Francisco,_Califoria_-_Geographicus_-_SanFrancisco-delkin-1943.jpg`,
    maker: "Delkin (via Geographicus)",
    license: "public_domain",
    w: 930,
    h: 1000,
    years: [1943, 1943],
  },
  {
    file: "illu_02.jpg",
    type: "illustration",
    title: "Bird's-eye view of Canonsburg, 1897",
    desc: "Panoramic town view of Canonsburg, Pennsylvania, every house drawn by hand.",
    url: `${C}Map_of_Canonsburg_1897.jpg`,
    maker: "Thaddeus Mortimer Fowler and James B. Moyer",
    license: "public_domain",
    w: 1000,
    h: 701,
    years: [1897, 1897],
  },
  {
    file: "niche_00.jpg",
    type: "niche",
    title: "Sanborn fire map, Spokane Falls, 1889",
    desc: "Sheet 2 of the Sanborn fire insurance atlas: building materials, mills and the falls.",
    url: `${C}Sanborn_Fire_Insurance_map,_Spokane_Falls,_1889,_Sheet_2.png`,
    maker: "Sanborn Map Company",
    license: "public_domain",
    w: 843,
    h: 1000,
    years: [1889, 1889],
  },
  {
    file: "niche_01.jpg",
    type: "niche",
    title: "Boston rapid transit lines, 1950",
    desc: "The Metropolitan Transit Authority's 1950 map of rapid transit lines.",
    url: `${C}1950_M.T.A._subway_map.png`,
    maker: "Metropolitan Transit Authority",
    license: "public_domain",
    w: 974,
    h: 1000,
    years: [1950, 1950],
  },
  {
    file: "niche_02.jpg",
    type: "niche",
    title: "Sanborn fire map, Las Vegas, 1923",
    desc: "Index plate of the 1923 Sanborn atlas of Las Vegas, Nevada, when it was a railroad town.",
    url: `${C}Sanborn_Fire_Insurance_Map_from_Las_Vegas,_Clark_County,_Nevada,_1923,_Plate_0001.jpg`,
    maker: "Sanborn Map Company",
    license: "public_domain",
    w: 848,
    h: 1000,
    years: [1923, 1923],
  },
  {
    file: "state_00.jpg",
    type: "state",
    title: "Colton's new map of Texas",
    desc: "Colton's atlas map of the State of Texas, counties hand-coloured.",
    url: `${C}Colton%27s_New_Map_of_the_State_of_Texas._(IA_dr_coltons-new-map-of-the-state-of-texas-2441084).jpg`,
    maker: "G. W. Colton",
    license: "public_domain",
    w: 1000,
    h: 576,
  },
  {
    file: "state_01.jpg",
    type: "state",
    title: "Map of the State of Iowa",
    desc: "Taintor Brothers and Merrill atlas map of Iowa with counties and railroads.",
    url: `${C}Map_of_the_State_of_Iowa._(IA_dr_map-of-the-state-of-iowa-9731017).jpg`,
    maker: "Taintor Brothers & Merrill",
    license: "public_domain",
    w: 1000,
    h: 794,
  },
  {
    file: "state_02.jpg",
    type: "state",
    title: "Map of the State of Alabama",
    desc: "Taintor Brothers and Merrill atlas map of Alabama, down to the Gulf.",
    url: `${C}Map_of_the_State_of_Alabama._(IA_dr_map-of-the-state-of-alabama-9731022).jpg`,
    maker: "Taintor Brothers & Merrill",
    license: "public_domain",
    w: 773,
    h: 1000,
  },
];

const [exists] = await db
  .select({ id: users.id })
  .from(users)
  .where(eq(users.clerkUserId, CURATOR));
if (exists) {
  const added = await addExtras(exists.id);
  console.log(`Seed already present; added ${added} new sample maps.`);
  process.exit(0);
}

const curatorId = newId();
await db.insert(users).values({
  id: curatorId,
  clerkUserId: CURATOR,
  handle: "ogmapfolk",
  handleFold: foldHandle("ogmapfolk"),
  displayName: "OG Map Folk",
  avatarUrl: "/seed/ogmapfolk.png",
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
      topics: suggestTopics(title, s.desc),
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

const added = await addExtras(curatorId);
console.log(`Added ${added} sample maps of the other types.`);

const res = (await db.execute(
  sql`select count(*)::int as n from maps where status = 'ready'`,
)) as unknown as { rows: Array<{ n: number }> };
console.log(`Seeded @ogmapfolk, ${res.rows[0].n} ready maps and ${cols.length} collections.`);
process.exit(0);

/** Adds the `extras` that aren't in the database yet (matched by media key). Safe to run again. */
async function addExtras(ownerId: string): Promise<number> {
  let added = 0;
  let minute = 5;
  for (const e of extras) {
    const key = `seed/${e.file}`;
    const [have] = await db
      .select({ id: maps.id })
      .from(maps)
      .where(eq(maps.mediaKey, key))
      .limit(1);
    if (have) continue;
    const id = newId();
    await db.insert(maps).values({
      id,
      slug: slugify(e.title),
      ownerId,
      kind: "image",
      type: e.type,
      title: e.title,
      description: e.desc,
      topics: suggestTopics(e.title, e.desc),
      mediaKey: key,
      originalKey: key,
      width: e.w,
      height: e.h,
      mime: "image/jpeg",
      aiLabel: e.ai ? "assisted" : "none",
      mapDate: e.years ? `[${e.years[0]}-01-01,${e.years[1]}-12-31]` : null,
      saveCount: (e.w + e.h) % 23,
      createdAt: new Date(Date.now() - (minute += 23) * 60_000),
    });
    await db
      .insert(mapSources)
      .values({ mapId: id, origin: "found", sourceUrl: e.url, maker: e.maker, license: e.license });
    await db.update(maps).set({ status: "ready" }).where(eq(maps.id, id));
    await db.insert(activity).values({ id: newId(), actorId: ownerId, verb: "posted", mapId: id });
    added++;
  }
  return added;
}
