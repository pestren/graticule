/**
 * J3: what we send to Sentry carries no personal data. Emails, phone numbers, IP addresses,
 * cookies, auth headers and invite codes are removed before an event leaves the server or browser.
 */
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const PHONE = /\+?\d[\d\s().-]{8,}\d/g;
const SECRET_KEYS =
  /^(authorization|cookie|set-cookie|x-forwarded-for|x-real-ip|email|ip|ip_address|code|invite|token|password)$/i;

export function scrubText(s: string): string {
  return s.replace(EMAIL, "[email]").replace(IPV4, "[ip]").replace(PHONE, "[phone]");
}

export function scrub<T>(v: T, depth = 0): T {
  if (depth > 8 || v == null) return v;
  if (typeof v === "string") return scrubText(v) as T;
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1)) as T;
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>))
      out[k] = SECRET_KEYS.test(k) ? "[removed]" : scrub(x, depth + 1);
    return out as T;
  }
  return v;
}

/** Sentry beforeSend: drop the user block and scrub everything else. */
export function beforeSend<E extends { user?: unknown; request?: unknown }>(event: E): E {
  const e = scrub(event);
  if (e.user) e.user = { id: (e.user as { id?: string }).id } as E["user"];
  return e;
}
