import { apiMember, getDb, handle } from "@/lib/api";
import { mediaUrl } from "@/lib/media";
import { processUpload } from "@/lib/posting";

export const maxDuration = 60;

/** Step 04c–05: scan, re-encode, thumbnails, fingerprint; tells the form about a duplicate. */
export async function POST(_req: Request, ctx: RouteContext<"/api/uploads/[id]/process">) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const { id } = await ctx.params;
    const r = await processUpload(getDb(), me, id);
    return { ...r, preview: mediaUrl(r.mediaKey.replace("1600.jpg", "800.jpg")) };
  });
}
