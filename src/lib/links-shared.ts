import { z } from "zod";

const LINK_ERROR = "Enter a web address, like yoursite.com or https://yoursite.com/maps";

/** A profile link: a real http(s) web address with a domain name. "yoursite.com" gets https://
 * added. No other schemes (javascript:, mailto:), no bare words, localhost or IP addresses. */
export const profileLinkSchema = z
  .string()
  .trim()
  .max(200, "Links are up to 200 characters.")
  .transform((s) => (s && !/^[a-z][a-z0-9+.-]*:/i.test(s) ? `https://${s}` : s))
  .pipe(
    z.union([
      z.literal(""),
      z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: LINK_ERROR }),
    ]),
  );

/** Checks a link as typed. `url` is null when the box is empty (no link). */
export function parseProfileLink(
  raw: string,
): { ok: true; url: string | null } | { ok: false; error: string } {
  const r = profileLinkSchema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues.find((i) => i.code !== "invalid_union") ?? r.error.issues[0];
    const msg = issue?.message?.startsWith("Links are") ? issue.message : LINK_ERROR;
    return { ok: false, error: msg };
  }
  return { ok: true, url: r.data ? new URL(r.data).toString() : null };
}
