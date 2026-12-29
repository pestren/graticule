import { apiMember, enforce, getDb, handle } from "@/lib/api";
import { startFromLink, startUpload } from "@/lib/posting";

/** Step 04a: start a post from a file (returns where to upload it) or from a pasted link. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await apiMember();
    if (me instanceof Response) return me;
    const db = getDb();
    await enforce(db, "uploadStart", me.id);
    const body = (await req.json()) as {
      link?: string;
      file?: { name: string; size: number; type: string };
      count?: number;
    };
    if (body.link) await enforce(db, "linkFetch", me.id);
    if (body.link) return startFromLink(db, me, String(body.link));
    if (!body.file) return Response.json({ error: "Pick a file." }, { status: 400 });
    return startUpload(db, me, { ...body.file, count: body.count });
  });
}
