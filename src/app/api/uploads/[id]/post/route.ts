import { apiMember, getDb, handle } from "@/lib/api";
import { finishPost, type Details } from "@/lib/posting";

export const maxDuration = 60;

/** Step 08: details + source, then the checks. */
export async function POST(req: Request, ctx: RouteContext<"/api/uploads/[id]/post">) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const { id } = await ctx.params;
    return finishPost(getDb(), me, id, (await req.json()) as Details);
  });
}
