import { getDb } from "@/db";
import { getObject } from "@/lib/storage";

/**
 * Serves processed images from the database store (used when R2 isn't set up). Only re-encoded
 * images (m/…) and avatars (a/…) are public; originals (o/…) are never served.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/media/[...key]">) {
  const { key } = await ctx.params;
  const k = key.join("/");
  if (!/^(m|a)\/[0-9a-f-]{36}\/[a-z0-9.]+$/.test(k))
    return new Response("Not found", { status: 404 });
  const obj = await getObject(getDb(), k);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(obj.data), {
    headers: {
      "content-type": obj.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
