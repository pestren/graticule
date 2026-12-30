/**
 * Fetching a URL someone pasted (I16) without letting them reach our own network (SSRF):
 * https only, every hop's address checked against private ranges, at most 3 redirects,
 * 10 seconds, 50 MB. The address is checked twice: once up front for a clear message, and again
 * by the connection itself (PINNED below), so a name that resolves to a public address for the
 * check and a private one a moment later (DNS rebinding) still can't get through.
 */
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

export class FetchRefused extends Error {}

export const FETCH_LIMITS = { redirects: 3, timeoutMs: 10_000, maxBytes: 50 * 1024 * 1024 };

/** True for loopback, private, link-local (cloud metadata), CGNAT, multicast and reserved addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return true;
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
}

/**
 * Every connection this module opens resolves its host through here, and refuses to connect when
 * any address is private: the check happens on the exact address the socket will use.
 */
const PINNED = new Agent({
  connect: {
    lookup(hostname, options, cb) {
      dnsLookup(hostname, { all: true }, (err, addrs: LookupAddress[]) => {
        if (err) return cb(err, "", 0);
        if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address)))
          return cb(new FetchRefused("That address isn't allowed."), "", 0);
        if ((options as { all?: boolean }).all)
          return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, addrs);
        cb(null, addrs[0]!.address, addrs[0]!.family);
      });
    },
  },
});

async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new FetchRefused("That isn't a valid link.");
  }
  if (u.protocol !== "https:") throw new FetchRefused("Links must start with https://.");
  if (u.username || u.password) throw new FetchRefused("Links can't contain a login.");
  if (u.port && u.port !== "443") throw new FetchRefused("Links can't use a custom port.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new FetchRefused("We couldn't find that website.");
  if (addrs.some((a) => isPrivateAddress(a.address)))
    throw new FetchRefused("That address isn't allowed.");
  return u;
}

export async function safeFetch(
  raw: string,
  opts: { maxBytes?: number; accept?: string } = {},
): Promise<{ url: string; mime: string; data: Buffer }> {
  const max = opts.maxBytes ?? FETCH_LIMITS.maxBytes;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_LIMITS.timeoutMs);
  try {
    let url = await checkUrl(raw);
    for (let hop = 0; ; hop++) {
      const res = await undiciFetch(url, {
        dispatcher: PINNED,
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "user-agent": "GraticuleBot/1.0 (+https://graticule.pestren.com)",
          accept: opts.accept ?? "*/*",
        },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        if (hop >= FETCH_LIMITS.redirects)
          throw new FetchRefused("That link redirects too many times.");
        url = await checkUrl(new URL(res.headers.get("location")!, url).toString());
        continue;
      }
      if (!res.ok || !res.body) throw new FetchRefused(`That page answered ${res.status}.`);
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > max) throw new FetchRefused("That file is too big.");
      const chunks: Uint8Array[] = [];
      let total = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        total += chunk.length;
        if (total > max) throw new FetchRefused("That file is too big.");
        chunks.push(chunk);
      }
      return {
        url: url.toString(),
        mime: (res.headers.get("content-type") ?? "").split(";")[0].trim(),
        data: Buffer.concat(chunks),
      };
    }
  } catch (e) {
    if (e instanceof FetchRefused) throw e;
    if ((e as { cause?: unknown }).cause instanceof FetchRefused)
      throw (e as { cause: FetchRefused }).cause;
    if ((e as Error).name === "AbortError")
      throw new FetchRefused("That link took too long to answer.");
    throw new FetchRefused("We couldn't fetch that link.");
  } finally {
    clearTimeout(timer);
  }
}

/** From an HTML page, the map image it shares (og:image / twitter:image) and its title. */
export function pageImage(
  html: string,
  base: string,
): { image: string | null; title: string | null } {
  const meta = (prop: string) =>
    html.match(
      new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, "i"),
    )?.[1] ??
    html.match(
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, "i"),
    )?.[1] ??
    null;
  const img = meta("og:image") ?? meta("twitter:image");
  const title = meta("og:title") ?? html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] ?? null;
  let image: string | null = null;
  if (img) {
    try {
      image = new URL(img.replace(/&amp;/g, "&"), base).toString();
    } catch {
      image = null;
    }
  }
  return { image, title: title?.replace(/&amp;/g, "&").trim() ?? null };
}
