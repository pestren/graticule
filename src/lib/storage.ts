/**
 * File storage. Cloudflare R2 when its five R2_* settings are present: the browser uploads straight
 * to R2 with a short-lived presigned PUT. The bucket stays private; images are served by /api/media.
 * Without R2, files live in the `media_objects` table and uploads go through /api/uploads/[id]/file,
 * which caps them at DB_STORE_MAX (Vercel's request body limit is 4.5 MB).
 */
import { AwsClient } from "aws4fetch";
import { eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { mediaObjects } from "@/db/schema";

export const DB_STORE_MAX = 4 * 1024 * 1024;

type R2 = { client: AwsClient; endpoint: string };
function r2(): R2 | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_UPLOADS } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_UPLOADS)
    return null;
  return {
    client: new AwsClient({
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
    }),
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET_UPLOADS}`,
  };
}

export const usingR2 = () => r2() !== null;

/** Largest upload this deployment accepts for one map image. */
export const maxImageBytes = () => (usingR2() ? 50 * 1024 * 1024 : DB_STORE_MAX);

/**
 * Where the browser sends the file. R2: a presigned PUT valid 10 minutes, signed for this exact
 * length and type, so a bigger file or a different type is refused by R2 itself.
 */
export async function uploadTarget(
  key: string,
  mime: string,
  bytes: number,
  mapId: string,
): Promise<{ url: string; headers: Record<string, string> }> {
  const s = r2();
  if (!s) return { url: `/api/uploads/${mapId}/file`, headers: { "content-type": mime } };
  const url = new URL(`${s.endpoint}/${key}`);
  url.searchParams.set("X-Amz-Expires", "600");
  const signed = await s.client.sign(
    new Request(url, {
      method: "PUT",
      headers: { "content-type": mime, "content-length": String(bytes) },
    }),
    { aws: { signQuery: true, allHeaders: true } },
  );
  return { url: signed.url, headers: { "content-type": mime } };
}

export async function putObject(db: DB, key: string, data: Buffer, mime: string) {
  const s = r2();
  if (s) {
    const res = await s.client.fetch(`${s.endpoint}/${key}`, {
      method: "PUT",
      body: new Uint8Array(data),
      headers: { "content-type": mime, "cache-control": "public, max-age=31536000, immutable" },
    });
    if (!res.ok) throw new Error(`R2 put ${res.status}`);
    return;
  }
  await db
    .insert(mediaObjects)
    .values({ key, mime, data, bytes: data.length })
    .onConflictDoUpdate({ target: mediaObjects.key, set: { mime, data, bytes: data.length } });
}

export async function getObject(
  db: DB,
  key: string,
): Promise<{ data: Buffer; mime: string } | null> {
  const s = r2();
  if (s) {
    const res = await s.client.fetch(`${s.endpoint}/${key}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 get ${res.status}`);
    return {
      data: Buffer.from(await res.arrayBuffer()),
      mime: res.headers.get("content-type") ?? "application/octet-stream",
    };
  }
  const [row] = await db.select().from(mediaObjects).where(eq(mediaObjects.key, key)).limit(1);
  return row ? { data: Buffer.from(row.data as Uint8Array), mime: row.mime } : null;
}

export async function deleteObjects(db: DB, keys: string[]) {
  if (keys.length === 0) return;
  const s = r2();
  if (s) {
    await Promise.all(keys.map((k) => s.client.fetch(`${s.endpoint}/${k}`, { method: "DELETE" })));
    return;
  }
  await db.delete(mediaObjects).where(inArray(mediaObjects.key, keys));
}

/** Health check (J4): can we reach the store? */
export async function storageOk(db: DB): Promise<boolean> {
  const s = r2();
  if (!s) {
    await db.select({ k: mediaObjects.key }).from(mediaObjects).limit(1);
    return true;
  }
  const res = await s.client.fetch(`${s.endpoint}?list-type=2&max-keys=1`);
  return res.ok;
}
