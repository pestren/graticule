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

/** Groups on the "What maps would you like to see?" step (storyboard 08). */
export const INTEREST_GROUPS: Array<{ name: string; types: MapType[] }> = [
  { name: "Popular", types: ["historic", "orbit", "artisanal", "planet"] },
  { name: "Craft and pros", types: ["3d", "illustration", "professional", "state"] },
  { name: "Land and life", types: ["farm", "animal", "ai_assisted", "niche"] },
];

export const isMapType = (v: string): v is MapType => (MAP_TYPES as readonly string[]).includes(v);
export { MAP_TYPES, type MapType };
