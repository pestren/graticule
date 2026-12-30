/**
 * Topic tags: what a map is about (cities, rivers, transit…), next to its one map type (how it was
 * made). A map has up to 3. The list is fixed here, not typed in freely, so tags can't be used for
 * spam or abuse; add a topic by adding a line. Slugs never change once used: maps store them.
 */
export const TOPICS = [
  {
    slug: "cities",
    label: "Cities & towns",
    words:
      /\b(city|cities|town|downtown|street|grid|mall|francisco|vegas|spokane|boston|canonsburg|milpitas)\b/i,
  },
  {
    slug: "rivers",
    label: "Rivers & creeks",
    words: /\b(river|creek|slough|lake|stream|waterdog|mussel|clubshell|pocketbook)s?\b/i,
  },
  {
    slug: "coasts",
    label: "Coasts & bays",
    words: /\b(coast|bay|sea|ocean|tide|tidal|mudflats?|shore|baltic|harbou?r)\b/i,
  },
  {
    slug: "wetlands",
    label: "Marshes & wetlands",
    words: /\b(marsh|wetland|salt (pond|flat)s?|slough|alviso|ponds?)\b/i,
  },
  { slug: "islands", label: "Islands", words: /\b(island|isles?|archipelago)s?\b/i },
  {
    slug: "mountains",
    label: "Mountains & ice",
    words: /\b(mount|mountain|everest|glacier|peak|summit|himalaya|alps|malaspina)s?\b/i,
  },
  {
    slug: "transit",
    label: "Transit & roads",
    words: /\b(transit|rail|railway|subway|metro|road|interchange|freeway|highway|880|237)s?\b/i,
  },
  {
    slug: "buildings",
    label: "Buildings & property",
    words:
      /\b(sanborn|fire map|building|roofs?|warehouse|apartment|hospital|business park|industrial|parking)s?\b/i,
  },
  {
    slug: "land-use",
    label: "Land use",
    words: /\b(land cover|land use|orchards?|farmland|ranch|fields?|solar|wells)\b/i,
  },
  { slug: "trails", label: "Trails & parks", words: /\b(trail|park|hike|hiking|camp)s?\b/i },
  {
    slug: "fantasy",
    label: "Fantasy & fiction",
    words: /\b(pirate|treasure|fantasy|fictional|imaginary|forty isles)\b/i,
  },
  {
    slug: "exploration",
    label: "Exploration & voyages",
    words: /\b(voyage|expedition|explorer|route|navigation|portolan)s?\b/i,
  },
  {
    slug: "borders",
    label: "Borders & war",
    words: /\b(border|war|battle|front|military|frontier|territory)s?\b/i,
  },
  {
    slug: "space",
    label: "Moon & space",
    words: /\b(moon|lunar|mars|martian|planetary|asteroid|galaxy|stars?)\b/i,
  },
  {
    slug: "climate",
    label: "Weather & climate",
    words: /\b(weather|climate|rain|storm|hurricane|temperature|drought|flood)s?\b/i,
  },
  {
    slug: "seafloor",
    label: "Ocean floor",
    words: /\b(bathymetry|seafloor|ocean floor|seabed|depths?)\b/i,
  },
  {
    slug: "data",
    label: "Data & census",
    words: /\b(census|population|density|machine-classified|statistics)\b/i,
  },
  {
    slug: "bird-eye",
    label: "Bird's-eye views",
    words: /\b(bird'?s-eye|panorama|pictorial|picture map|aerial view)\b/i,
  },
] as const;

export type Topic = (typeof TOPICS)[number]["slug"];
export const MAX_TOPICS = 3;

const BY_SLUG = new Map<string, (typeof TOPICS)[number]>(TOPICS.map((t) => [t.slug, t]));
export const isTopic = (v: string): v is Topic => BY_SLUG.has(v);
export const topicLabel = (slug: string) => BY_SLUG.get(slug)?.label ?? slug;

/** Keeps known topics only, no repeats, at most 3, in the order given. */
export function cleanTopics(input: unknown): Topic[] {
  if (!Array.isArray(input)) return [];
  const out: Topic[] = [];
  for (const v of input)
    if (typeof v === "string" && isTopic(v) && !out.includes(v) && out.length < MAX_TOPICS)
      out.push(v);
  return out;
}

/** Suggests up to 3 topics from a map's title and description (used when the poster picks none). */
export function suggestTopics(title: string, description?: string | null): Topic[] {
  const hits: Topic[] = [];
  // The title says most about a map, so its matches come first; the description fills the rest.
  for (const text of [title, description ?? ""])
    for (const t of TOPICS)
      if (t.words.test(text) && !hits.includes(t.slug) && hits.length < MAX_TOPICS)
        hits.push(t.slug);
  return hits;
}
