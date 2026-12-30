/**
 * Where a stored file is served from. Production: the R2 media domain. Local dev without R2:
 * files under public/ (seed images) or the database store served by /api/media (lib/storage.ts).
 */
export function mediaUrl(key: string | null | undefined): string {
  if (!key) return "";
  if (key.startsWith("seed/")) return `/${key}`;
  // Always through our route: it serves only cleaned copies (m/, a/), never originals (o/),
  // so the R2 bucket itself stays private.
  return `/api/media/${key}`;
}
