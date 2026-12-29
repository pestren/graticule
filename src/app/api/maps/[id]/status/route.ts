import { and, eq } from "drizzle-orm";
import { maps } from "@/db/schema";
import { apiMember, getDb, handle } from "@/lib/api";

/** Polled every 2 s by "Checking your map" (I12). Only the poster can ask. */
export async function GET(_req: Request, ctx: RouteContext<"/api/maps/[id]/status">) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const { id } = await ctx.params;
    const [m] = await getDb()
      .select({ status: maps.status, slug: maps.slug, reason: maps.statusReason })
      .from(maps)
      .where(and(eq(maps.id, id), eq(maps.ownerId, me.id)))
      .limit(1);
    if (!m) return Response.json({ error: "Not found" }, { status: 404 });
    return m;
  });
}
