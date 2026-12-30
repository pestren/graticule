/**
 * Posting a map, step by step (storyboard 13 / TODO I1–I16). Every rule is checked here on the
 * server, whatever the browser shows: karma, daily limit, one file, type and size, source.
 */
import { cleanTopics, suggestTopics } from "./topics";
import { and, desc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { activity, collections, maps, mapSources, saves, users } from "@/db/schema";
import { audit } from "./audit";
import { dailyPostLimit } from "./karma";
import { newId } from "./ids";
import { isMapType, MAP_TYPE_LABELS } from "./map-types";
import { ensureProfileCollection, UserError } from "./maps";
import { IMAGE_TYPES, processImage, scan, sniff } from "./media-process";
import { moderate, type Classifier } from "./moderation";
import { pageImage, safeFetch } from "./safe-fetch";
import { slugify } from "./slug";
import { deleteObjects, getObject, maxImageBytes, putObject, uploadTarget } from "./storage";
import type { User } from "./users";

export const DRAFT_TITLE = "Untitled map";
export const DRAFT_DAYS = 7;

/** Posts that count toward today's limit (anything past a draft). */
export async function postsToday(db: DB, userId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(maps)
    .where(
      and(
        eq(maps.ownerId, userId),
        inArray(maps.status, ["processing", "ready", "in_review"]),
        gte(maps.createdAt, sql`date_trunc('day', now())`),
      ),
    );
  return Number(n);
}

/** Step 01–02: may this person post right now? Throws a message they can read. */
export async function assertCanPost(db: DB, me: User) {
  if (me.status !== "active") throw new UserError("Your account can't post right now.");
  const limit = dailyPostLimit(me);
  if (limit === 0) throw new UserError("Not enough karma to post yet. Posting opens at 100.");
  if (limit !== null) {
    const today = await postsToday(db, me.id);
    if (today >= limit) throw new UserError(`You've posted ${today} today. Back tomorrow.`);
  }
}

/** Step 03–04a: a pending map and where to send the file. */
export async function startUpload(
  db: DB,
  me: User,
  file: { name: string; size: number; type: string; count?: number },
) {
  await assertCanPost(db, me);
  if ((file.count ?? 1) > 1) throw new UserError("One map per post. Pick one.");
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type))
    throw new UserError("That file type isn't supported. Use JPG, PNG, WebP, AVIF or TIFF.");
  const max = maxImageBytes();
  if (file.size <= 0 || file.size > max)
    throw new UserError(
      `That file is too big. Images can be up to ${Math.round(max / 1024 / 1024)} MB here.`,
    );
  const id = newId();
  const key = `o/${id}/original`;
  await db.insert(maps).values({
    id,
    slug: slugify(file.name.replace(/\.[a-z0-9]+$/i, "") || "map"),
    ownerId: me.id,
    status: "pending",
    kind: "image",
    type: me.interests[0] && isMapType(me.interests[0]) ? me.interests[0] : "historic",
    title: DRAFT_TITLE,
    originalKey: key,
    bytes: file.size,
    mime: file.type,
  });
  return { mapId: id, upload: await uploadTarget(key, file.type, file.size, id), maxBytes: max };
}

/** Step 2 alternative: paste a link. We fetch it (SSRF-guarded) and keep the page as the source link. */
export async function startFromLink(db: DB, me: User, link: string) {
  await assertCanPost(db, me);
  const page = await safeFetch(link, { accept: "text/html,image/*" });
  let image = page;
  let suggestedTitle: string | null = null;
  if (!page.mime.startsWith("image/")) {
    const found = pageImage(page.data.toString("utf8").slice(0, 500_000), page.url);
    if (!found.image)
      throw new UserError("We couldn't find a map image on that page. Try uploading it.");
    suggestedTitle = found.title;
    image = await safeFetch(found.image, { maxBytes: maxImageBytes(), accept: "image/*" });
  }
  const mime = sniff(image.data);
  if (!mime) throw new UserError("That link isn't an image we support.");
  const id = newId();
  const key = `o/${id}/original`;
  await db.insert(maps).values({
    id,
    slug: slugify(suggestedTitle ?? "map"),
    ownerId: me.id,
    status: "pending",
    kind: "image",
    type: me.interests[0] && isMapType(me.interests[0]) ? me.interests[0] : "historic",
    title: DRAFT_TITLE,
    linkUrl: page.url,
    originalKey: key,
    bytes: image.data.length,
    mime,
  });
  await putObject(db, key, image.data, mime);
  return { mapId: id, sourceUrl: page.url, suggestedTitle: suggestedTitle?.slice(0, 80) ?? null };
}

async function myDraft(db: DB, me: User, mapId: string) {
  const [m] = await db
    .select()
    .from(maps)
    .where(and(eq(maps.id, mapId), eq(maps.ownerId, me.id), isNull(maps.deletedAt)))
    .limit(1);
  if (!m) throw new UserError("That upload wasn't found.");
  return m;
}

/** Fallback upload path (no R2): the bytes come through our API, capped by the store. */
export async function receiveFile(db: DB, me: User, mapId: string, data: Buffer) {
  const m = await myDraft(db, me, mapId);
  if (m.status !== "pending") throw new UserError("This upload is already finished.");
  if (data.length > maxImageBytes() || (m.bytes && data.length !== m.bytes))
    throw new UserError("The file size doesn't match what was announced.");
  await putObject(db, m.originalKey!, data, m.mime ?? "application/octet-stream");
}

export type Duplicate = { slug: string; title: string; handle: string; saves: number; id: string };

/** Step 04c–05: sniff, scan, re-encode, thumbnails, fingerprint, look for an existing copy. */
export async function processUpload(db: DB, me: User, mapId: string) {
  const m = await myDraft(db, me, mapId);
  if (m.mediaKey)
    return {
      width: m.width!,
      height: m.height!,
      mediaKey: m.mediaKey,
      duplicate: await findDuplicate(db, m.id, m.phash),
    };
  const obj = await getObject(db, m.originalKey!);
  if (!obj) throw new UserError("The upload didn't arrive. Please try again.");
  const real = sniff(obj.data);
  if (!real) throw new UserError("That file isn't an image we support.");
  const v = scan(obj.data);
  if (!v.clean) {
    await deleteObjects(db, [m.originalKey!]);
    await db
      .update(maps)
      .set({ status: "rejected", statusReason: v.reason })
      .where(eq(maps.id, m.id));
    throw new UserError(v.reason ?? "The file failed the virus check.");
  }
  let p;
  try {
    p = await processImage(obj.data);
  } catch {
    throw new UserError("We couldn't read that image. Is the file complete?");
  }
  for (const o of p.outputs) await putObject(db, `m/${m.id}/${o.size}.jpg`, o.data, "image/jpeg");
  const mediaKey = `m/${m.id}/1600.jpg`;
  await db
    .update(maps)
    .set({ mediaKey, width: p.width, height: p.height, mime: real, phash: p.phash })
    .where(eq(maps.id, m.id));
  return {
    width: p.width,
    height: p.height,
    mediaKey,
    duplicate: await findDuplicate(db, m.id, p.phash),
  };
}

/** A posted map whose fingerprint is within 6 bits of this one. */
export async function findDuplicate(
  db: DB,
  mapId: string,
  phash: string | null,
): Promise<Duplicate | null> {
  if (!phash) return null;
  const [d] = await db
    .select({
      id: maps.id,
      slug: maps.slug,
      title: maps.title,
      handle: users.handle,
      saves: maps.saveCount,
    })
    .from(maps)
    .innerJoin(users, eq(users.id, maps.ownerId))
    .where(
      and(
        ne(maps.id, mapId),
        eq(maps.status, "ready"),
        isNull(maps.deletedAt),
        sql`${maps.phash} is not null and bit_count(${maps.phash} # ${phash}::bit(64)) <= 6`,
      ),
    )
    .orderBy(sql`bit_count(${maps.phash} # ${phash}::bit(64))`)
    .limit(1);
  return d ? { ...d, handle: d.handle ?? "someone" } : null;
}

export type Details = {
  title: string;
  description?: string;
  type: string;
  collectionId?: string | null;
  aiAssisted?: boolean;
  /** Up to 3 topic slugs; when none are picked they're suggested from the title and description. */
  topics?: string[];
  duplicateOf?: string | null;
  source:
    | { origin: "found"; sourceUrl: string; maker: string; license: string }
    | { origin: "made"; attest: boolean; license: string; dataUsed?: string };
};

const LICENSES = ["public_domain", "cc_by", "cc_by_nc", "all_rights", "unknown"];

/** The same rules the form shows, checked again here (I9, I10). Returns a cleaned copy. */
export function validateDetails(d: Details) {
  const title = (d.title ?? "").trim();
  if (!title || title === DRAFT_TITLE) throw new UserError("Add a title.");
  if (title.length > 80) throw new UserError("Titles are up to 80 characters.");
  const description = (d.description ?? "").trim();
  if (description.length > 500) throw new UserError("Descriptions are up to 500 characters.");
  if ((description.match(/https?:\/\//g) ?? []).length > 1)
    throw new UserError("One link per post.");
  if (!isMapType(d.type)) throw new UserError("Pick a map type.");
  const s = d.source;
  if (!s) throw new UserError("Add a source first.");
  if (!LICENSES.includes(s.license)) throw new UserError("Pick a licence.");
  if (s.origin === "found") {
    let u: URL;
    try {
      u = new URL(s.sourceUrl);
    } catch {
      throw new UserError("Add the link where you found it.");
    }
    if (!/^https?:$/.test(u.protocol))
      throw new UserError("The source link must be a web address.");
    if (!s.maker?.trim()) throw new UserError("Add the original maker.");
  } else if (s.origin === "made") {
    if (!s.attest) throw new UserError("Tick that you made it or hold the rights.");
  } else throw new UserError("Add a source first.");
  const picked = cleanTopics(d.topics);
  const topics = picked.length ? picked : suggestTopics(title, description);
  return { title, description: description || null, topics };
}

/** Step 07–08: details, source, checks. The map goes `processing` → `ready` / `in_review` / `rejected`. */
export async function finishPost(
  db: DB,
  me: User,
  mapId: string,
  d: Details,
  classifiers?: Classifier[],
) {
  const clean = validateDetails(d);
  await assertCanPost(db, me);
  const m = await myDraft(db, me, mapId);
  if (m.status !== "pending") throw new UserError("This map is already posted.");
  if (!m.mediaKey) throw new UserError("The file is still uploading.");
  const collectionId = d.collectionId ?? null;
  if (collectionId) {
    const [c] = await db
      .select({ o: collections.ownerId })
      .from(collections)
      .where(eq(collections.id, collectionId))
      .limit(1);
    if (!c || c.o !== me.id) throw new UserError("Pick one of your collections.");
  }
  const s = d.source;
  await db.transaction(async (tx) => {
    await tx
      .insert(mapSources)
      .values(
        s.origin === "found"
          ? {
              mapId,
              origin: "found",
              sourceUrl: s.sourceUrl.trim(),
              maker: s.maker.trim().slice(0, 200),
              license: s.license,
            }
          : {
              mapId,
              origin: "made",
              license: s.license,
              dataUsed: s.dataUsed?.trim().slice(0, 300) || null,
              rightsAttestedAt: new Date(),
            },
      )
      .onConflictDoNothing();
    await tx
      .update(maps)
      .set({
        slug: slugify(clean.title), // the address follows the final title, not the file name
        title: clean.title,
        description: clean.description,
        type: d.type,
        topics: clean.topics,
        aiLabel: d.aiAssisted || d.type === "ai_assisted" ? "assisted" : "none",
        duplicateOf: d.duplicateOf ?? null,
        status: "processing",
        createdAt: new Date(),
      })
      .where(eq(maps.id, mapId));
  });
  const img = await getObject(db, m.mediaKey);
  const verdict = await moderate(
    {
      title: clean.title,
      description: clean.description,
      type: d.type,
      aiLabel: d.aiAssisted || d.type === "ai_assisted" ? "assisted" : "none",
      image: img?.data ?? Buffer.alloc(0),
    },
    classifiers,
  );
  const status =
    verdict.result === "pass" ? "ready" : verdict.result === "unsure" ? "in_review" : "rejected";
  await db.transaction(async (tx) => {
    await tx
      .update(maps)
      .set({ status, statusReason: verdict.reason ?? null })
      .where(eq(maps.id, mapId));
    if (status === "ready") {
      const target = collectionId ?? (await ensureProfileCollection(tx as unknown as DB, me.id));
      const ins = await tx
        .insert(saves)
        .values({ collectionId: target, mapId, userId: me.id })
        .onConflictDoNothing()
        .returning({ m: saves.mapId });
      if (ins.length) {
        await tx
          .update(collections)
          .set({ itemCount: sql`${collections.itemCount} + 1` })
          .where(eq(collections.id, target));
        await tx
          .update(maps)
          .set({ saveCount: sql`${maps.saveCount} + 1` })
          .where(eq(maps.id, mapId));
      }
      await tx.insert(activity).values({ id: newId(), actorId: me.id, verb: "posted", mapId });
    }
  });
  await audit(db, me.id, "map_posted", { mapId, status });
  const [row] = await db.select({ slug: maps.slug }).from(maps).where(eq(maps.id, mapId));
  const limit = dailyPostLimit(me);
  return {
    slug: row.slug,
    status,
    reason: verdict.reason ?? null,
    today: await postsToday(db, me.id),
    limit,
    typeLabel: MAP_TYPE_LABELS[d.type as keyof typeof MAP_TYPE_LABELS],
  };
}

/** "Save theirs" on the duplicate card: drop my draft, save the existing map instead. */
export async function discardDraft(db: DB, me: User, mapId: string) {
  const m = await myDraft(db, me, mapId);
  if (m.status !== "pending") throw new UserError("Only drafts can be discarded.");
  await deleteObjects(
    db,
    [m.originalKey, ...[400, 800, 1600].map((s) => `m/${m.id}/${s}.jpg`)].filter(
      Boolean,
    ) as string[],
  );
  await db.delete(maps).where(eq(maps.id, m.id));
}

/** Edit later (I14): text and source only. The file can never be swapped. */
export async function editMap(
  db: DB,
  me: User,
  mapId: string,
  d: Omit<Details, "collectionId" | "duplicateOf">,
) {
  const clean = validateDetails(d);
  const [m] = await db
    .select({ ownerId: maps.ownerId, status: maps.status })
    .from(maps)
    .where(and(eq(maps.id, mapId), isNull(maps.deletedAt)))
    .limit(1);
  if (!m || m.ownerId !== me.id) throw new UserError("Only the poster can edit this map.");
  const s = d.source;
  await db.transaction(async (tx) => {
    await tx
      .update(maps)
      .set({
        title: clean.title,
        description: clean.description,
        type: d.type,
        topics: clean.topics,
        aiLabel: d.aiAssisted || d.type === "ai_assisted" ? "assisted" : "none",
      })
      .where(eq(maps.id, mapId));
    const values =
      s.origin === "found"
        ? {
            origin: "found",
            sourceUrl: s.sourceUrl.trim(),
            maker: s.maker.trim().slice(0, 200),
            license: s.license,
            dataUsed: null,
            rightsAttestedAt: null,
          }
        : {
            origin: "made",
            sourceUrl: null,
            maker: null,
            license: s.license,
            dataUsed: s.dataUsed?.trim() || null,
            rightsAttestedAt: new Date(),
          };
    await tx
      .insert(mapSources)
      .values({ mapId, ...values })
      .onConflictDoUpdate({
        target: mapSources.mapId,
        set: { ...values, confirmedAt: null, confirmedBy: null },
      });
  });
}

/** Daily job (I15): drafts older than 7 days and their files are deleted. */
export async function cleanupDrafts(db: DB, now = new Date()): Promise<number> {
  const old = await db
    .select({ id: maps.id, originalKey: maps.originalKey })
    .from(maps)
    .where(
      and(
        eq(maps.status, "pending"),
        lt(maps.createdAt, new Date(now.getTime() - DRAFT_DAYS * 864e5)),
      ),
    )
    .orderBy(desc(maps.createdAt))
    .limit(500);
  for (const m of old) {
    await deleteObjects(
      db,
      [m.originalKey, ...[400, 800, 1600].map((s) => `m/${m.id}/${s}.jpg`)].filter(
        Boolean,
      ) as string[],
    );
    await db.delete(maps).where(and(eq(maps.id, m.id), eq(maps.status, "pending")));
  }
  return old.length;
}
