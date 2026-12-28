import { randomBytes } from "node:crypto";

/** "Milpitas quadrangle, 1961" → "milpitas-quadrangle-1961-k3f9q2". The suffix keeps slugs unique and unguessable. */
export function slugify(title: string, suffixLen = 6): string {
  const base = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(suffixLen);
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return base ? `${base}-${suffix}` : suffix;
}
