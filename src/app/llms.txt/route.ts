import { connection } from "next/server";
import { MAP_TYPE_LABELS, type MapType } from "@/lib/map-types";
import { publicMaps, shelves, SITE, SITE_DESCRIPTION } from "@/lib/seo";

/** llms.txt (llmstxt.org): a plain summary of Graticule and its public pages, for AI assistants. */
export async function GET() {
  await connection();
  const rows = await publicMaps(200);
  const lines = [
    "# Graticule",
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Graticule is run by Pestren. Joining is by invite. Every map page shows who made the map, its source and its licence; maps made with AI are labelled. Maps belong to their creators: link to the map page and credit the creator rather than copying the image. See the Terms for what reuse is allowed.",
    "",
    "## About",
    `- [What Graticule is](${SITE}/about)`,
    `- [Explore maps](${SITE}/explore)`,
    `- [Terms of Service](${SITE}/legal/terms)`,
    `- [Community Guidelines](${SITE}/legal/guidelines)`,
    `- [Copyright Policy](${SITE}/legal/copyright)`,
    "",
    "## Browse by topic and type",
    ...shelves().map((s) => `- [${s.label}](${SITE}/maps/${s.slug})`),
    "",
    "## Recent maps",
    ...rows.map(
      (m) =>
        `- [${m.title.replace(/[[\]]/g, "")}](${SITE}/m/${m.slug}): ${MAP_TYPE_LABELS[m.type as MapType] ?? m.type} map${m.year ? `, ${m.year}` : ""}`,
    ),
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
