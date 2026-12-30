import { MAP_TYPES, type MapType } from "@/db/schema";

export const MAP_TYPE_LABELS: Record<MapType, string> = {
  historic: "Historic",
  orbit: "Orbit",
  planet: "Planet",
  ai_assisted: "AI-assisted",
  artisanal: "Artisanal",
  "3d": "3D",
  professional: "Professional",
  state: "State",
  illustration: "Illustration",
  farm: "Farm",
  animal: "Animal",
  niche: "Niche",
};

/** One line under each type when it's opened in Explore's topic list. */
export const MAP_TYPE_BLURBS: Record<MapType, string> = {
  historic: "Old surveys, topo sheets and city plans from before the freeways.",
  orbit: "Aerial photos looking straight down at roofs, roads and fields.",
  planet: "Satellite views of whole coastlines, ponds and seasons.",
  ai_assisted: "Maps made with AI help, labelled so you choose whether to see them.",
  artisanal: "Hand-drawn and hand-painted maps.",
  "3d": "Relief, terrain and globes you can almost touch.",
  professional: "Street maps, reference sheets and working maps.",
  state: "Whole states and their counties, old and new.",
  illustration: "Pictorial maps, bird's-eye views and storybook islands.",
  farm: "Fields, orchards and farmland seen from above.",
  animal: "Where species live: ranges, routes and habitats.",
  niche: "Odd projections, special-purpose plans and the delightfully specific.",
};

/** Groups on the "What maps would you like to see?" step (storyboard 08). */
export const INTEREST_GROUPS: Array<{ name: string; types: MapType[] }> = [
  { name: "Popular", types: ["historic", "orbit", "artisanal", "planet"] },
  { name: "Craft and pros", types: ["3d", "illustration", "professional", "state"] },
  { name: "Land and life", types: ["farm", "animal", "ai_assisted", "niche"] },
];

export const isMapType = (v: string): v is MapType => (MAP_TYPES as readonly string[]).includes(v);
export { MAP_TYPES, type MapType };
