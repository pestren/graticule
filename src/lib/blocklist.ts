/**
 * Words that keep a search term out of "Trending searches" (public on Explore). Matched as whole
 * words or word starts, after folding look-alike characters. Searching for them still works; they
 * just never get shown to everyone. Extend as needed.
 */
/** Blocked as whole words (plus a plural "s"), so "analog", "Sussex" or "Bombay" stay fine. */
const WORDS = [
  "shit",
  "cunt",
  "bitch",
  "whore",
  "slut",
  "porn",
  "nude",
  "naked",
  "sex",
  "sexy",
  "xxx",
  "dick",
  "cock",
  "pussy",
  "penis",
  "vagina",
  "boob",
  "tits",
  "anal",
  "rape",
  "nazi",
  "hitler",
  "kkk",
  "fag",
  "retard",
  "kill",
  "suicide",
  "terrorist",
  "bomb",
  "isis",
  "casino",
  "viagra",
  "onlyfans",
  "escort",
];
/** Blocked anywhere they start a word. */
const STARTS = ["fuck", "nigg", "porn", "faggot", "cunt"];

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0@]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/[4]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t");

const RE = new RegExp(`(^|[^a-z])((${WORDS.join("|")})s?([^a-z]|$)|(${STARTS.join("|")}))`, "i");

/** True when a term is fine to show publicly (no blocked word, no link, no email, not too long). */
export function isShowable(term: string): boolean {
  if (term.length > 40) return false;
  if (/https?:|www\.|@|\.(com|net|org|io|ru|xyz)\b/i.test(term)) return false;
  return !RE.test(fold(term));
}
