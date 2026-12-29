import { apiMember, getDb, handle } from "@/lib/api";
import { discardDraft } from "@/lib/posting";

/** "Save theirs" or closing the window: throw the draft and its files away. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/uploads/[id]">) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const { id } = await ctx.params;
    await discardDraft(getDb(), me, id);
  });
}
