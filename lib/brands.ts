/**
 * lib/brands.ts
 *
 * One spelling per aircon brand. ac_brand was free text and the data shows
 * it ("Starmex", "starmex ", "Mitusbishi"), which splits every report by
 * brand. Saves run through normalizeBrand(); unknown brands are kept as
 * typed (trimmed), so nothing real is ever lost.
 */

export const AC_BRANDS = [
  "Mitsubishi",
  "Daikin",
  "Panasonic",
  "LG",
  "Samsung",
  "Midea",
  "Fujitsu",
  "Toshiba",
  "Hitachi",
  "Gree",
  "Sharp",
  "York",
  "Carrier",
  "Starmex",
  "Haier",
  "Hisense",
  "Aux",
] as const;

/** Levenshtein distance, early-exiting once it passes `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, row[j]);
    }
    if (rowMin > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/**
 * "  daikin " → "Daikin", "Mitusbishi" → "Mitsubishi", "Mitsubishi Electric"
 * → "Mitsubishi". Anything not close to a known brand comes back trimmed but
 * otherwise as typed. Empty → null.
 */
export function normalizeBrand(raw: string | null | undefined): string | null {
  const trimmed = raw?.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  for (const brand of AC_BRANDS) {
    const b = brand.toLowerCase();
    // Exact, or the brand followed by a model/series ("Daikin iSmile").
    if (lower === b || lower.startsWith(b + " ")) return withRest(brand, trimmed.slice(b.length));
  }

  // Typos: only for words long enough that a near-miss is meaningful, so
  // "LG" vs "GE" can never be "corrected".
  const firstWord = lower.split(" ")[0];
  if (firstWord.length >= 5) {
    let best: string | null = null;
    let bestDistance = 3;
    for (const brand of AC_BRANDS) {
      if (brand.length < 5) continue;
      const d = distance(firstWord, brand.toLowerCase(), 2);
      if (d < bestDistance) {
        best = brand;
        bestDistance = d;
      }
    }
    if (best && bestDistance <= 2) return withRest(best, trimmed.slice(firstWord.length));
  }

  return trimmed;
}

/** Brand plus whatever followed it; "Electric" alone is dropped ("Mitsubishi Electric" is just Mitsubishi here). */
function withRest(brand: string, rest: string): string {
  const tail = rest.trim();
  return tail && !/^electric$/i.test(tail) ? `${brand} ${tail}` : brand;
}
