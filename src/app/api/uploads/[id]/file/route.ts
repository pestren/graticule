import { apiMember, getDb, handle } from "@/lib/api";
import { receiveFile } from "@/lib/posting";
import { maxImageBytes } from "@/lib/storage";

/** Upload target when R2 isn't configured. The length is checked before the body is read. */
export async function PUT(req: Request, ctx: RouteContext<"/api/uploads/[id]/file">) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const len = Number(req.headers.get("content-length") ?? 0);
    if (!len || len > maxImageBytes())
      return Response.json({ error: "That file is too big." }, { status: 413 });
    const { id } = await ctx.params;
    const data = Buffer.from(await req.arrayBuffer());
    await receiveFile(getDb(), me, id, data);
  });
}
