import { randomBytes } from "node:crypto";

/** "Milpitas quadrangle, 1961" → "milpitas-quadrangle-1961-k3f9q2". The suffix keeps slugs unique and unguessable. */
export function slugify(title: string, suffixLen = 6): string {
  const base = trimDashes(
    trimDashes(
      title
        .slice(0, 200) // titles are 80 at most; never work on more than this
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-"),
    ).slice(0, 60),
  );
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(suffixLen);
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return base ? `${base}-${suffix}` : suffix;
}

/** Drops leading and trailing "-" with a plain loop (a regex like /-+$/ can be slow on long input). */
function trimDashes(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s[a] === "-") a++;
  while (b > a && s[b - 1] === "-") b--;
  return s.slice(a, b);
}
