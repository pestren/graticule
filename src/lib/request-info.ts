import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/** Client IP as Vercel/Cloudflare report it. Only ever stored hashed. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0] ??
    "unknown"
  ).trim();
}

export function hashForLog(value: string): string {
  return createHash("sha256")
    .update(`${process.env.INVITE_HMAC_SECRET ?? "dev"}:${value}`)
    .digest("hex")
    .slice(0, 32);
}

export async function requestFingerprint() {
  const h = await headers();
  const ip = await clientIp();
  return { ip, ipHash: hashForLog(ip), userAgentHash: hashForLog(h.get("user-agent") ?? "") };
}
