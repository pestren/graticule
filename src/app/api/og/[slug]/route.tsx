import { ImageResponse } from "next/og";
import { getDb } from "@/db";
import { MAP_TYPE_LABELS, type MapType } from "@/lib/map-types";
import { getMap } from "@/lib/maps";
import { mediaUrl } from "@/lib/media";

/** 1200×630 share card for X, WhatsApp, iMessage (E5c): the map, its title, "on Graticule". Public maps only. */
export async function GET(req: Request, ctx: RouteContext<"/api/og/[slug]">) {
  const { slug } = await ctx.params;
  const m = await getMap(getDb(), slug, null);
  if (!m) return new Response("Not found", { status: 404 });
  // Fetch the image here (our own media URL, never user input) and inline it, so the renderer needs no network.
  const res = await fetch(new URL(mediaUrl(m.map.mediaKey), req.url));
  const mime = res.headers.get("content-type") ?? "image/jpeg";
  const src = `data:${mime};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  const type = MAP_TYPE_LABELS[m.map.type as MapType] ?? "";
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#f5f4f1" }}>
      <div style={{ display: "flex", width: 690, height: 630, overflow: "hidden" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          width={690}
          height={630}
          style={{ objectFit: "cover", width: 690, height: 630 }}
        />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 48px",
          width: 510,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{ fontSize: 22, letterSpacing: 3, color: "#B3122E", textTransform: "uppercase" }}
          >
            {type}
          </div>
          <div
            style={{
              fontSize: 50,
              fontWeight: 700,
              lineHeight: 1.1,
              color: "#1a1a18",
              marginTop: 16,
            }}
          >
            {m.map.title.slice(0, 80)}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 28, color: "#1a1a18" }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              border: "4px solid #1a1a18",
              marginRight: 14,
              display: "flex",
            }}
          />
          on Graticule
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
