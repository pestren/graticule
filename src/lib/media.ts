/**
 * Where a stored file is served from. Production: the R2 media domain. Local dev without R2:
 * files under public/ (seed images) or the database store served by /api/media (lib/storage.ts).
 */
export function mediaUrl(key: string | null | undefined): string {
  if (!key) return "";
  if (key.startsWith("seed/")) return `/${key}`;
  const base = process.env.NEXT_PUBLIC_MEDIA_URL ?? process.env.R2_PUBLIC_MEDIA_URL;
  if (base) return `${base.replace(/\/$/, "")}/${key}`;
  return `/api/media/${key}`;
}
