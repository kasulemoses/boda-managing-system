import { normalizePhone } from "@/lib/auth/identity";

/**
 * Firestore has no full-text search, so each rider stores `searchTokens`:
 * prefixes of every name word and of their phone numbers. Typing "mos",
 * "kasu" or "0772 12" then finds them with a single `array-contains` query.
 */

const MAX_NAME_PREFIX = 12;
const MIN_PREFIX = 2;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** "256772123456" → "0772123456" (local format). */
function localPhone(international: string): string {
  return international.startsWith("256") ? `0${international.slice(3)}` : international;
}

export function searchTokensFor(name: string, phones: (string | null | undefined)[]): string[] {
  const tokens = new Set<string>();
  for (const w of words(name)) {
    for (let n = MIN_PREFIX; n <= Math.min(w.length, MAX_NAME_PREFIX); n++) {
      tokens.add(w.slice(0, n));
    }
  }
  for (const raw of phones) {
    if (!raw) continue;
    const intl = normalizePhone(raw);
    if (!intl) continue;
    const local = localPhone(intl);
    tokens.add(intl);
    // Prefixes from 4 digits ("0772") up to the full number.
    for (let n = 4; n <= local.length; n++) tokens.add(local.slice(0, n));
  }
  return [...tokens];
}

export type SearchQuery =
  | { kind: "empty" }
  | { kind: "phone"; token: string }
  | { kind: "name"; token: string; rest: string[] };

/** Turn what was typed into the token to query with. */
export function parseSearch(input: string): SearchQuery {
  const trimmed = input.trim();
  const digits = trimmed.replace(/[^\d+]/g, "");
  if (/^\+?\d[\d\s-]*$/.test(trimmed) && digits.replace("+", "").length >= 4) {
    const plain = digits.replace("+", "");
    const local = plain.startsWith("256") ? `0${plain.slice(3)}` : plain;
    return { kind: "phone", token: local.startsWith("0") ? local : `0${local}` };
  }
  const w = words(trimmed);
  if (w.length === 0 || w[0].length < MIN_PREFIX) return { kind: "empty" };
  return { kind: "name", token: w[0].slice(0, MAX_NAME_PREFIX), rest: w.slice(1) };
}

/** Client-side check for the extra words after the first ("moses kas"). */
export function matchesRest(name: string, rest: string[]): boolean {
  const nameWords = words(name);
  return rest.every((r) => nameWords.some((w) => w.startsWith(r)));
}
