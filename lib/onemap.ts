/**
 * lib/onemap.ts — Singapore postal code → address, via OneMap (SLA).
 *
 * Server only. OneMap's search needs an access token (an anonymous call
 * answers 401), which comes from a free OneMap account: set ONEMAP_EMAIL and
 * ONEMAP_PASSWORD. Tokens last about three days; one is kept in memory and
 * refreshed shortly before it expires.
 */

const BASE = "https://www.onemap.gov.sg";

export type OneMapAddress = {
  /** "123 Ang Mo Kio Avenue 6, Singapore 560123" — ready to paste. */
  label: string;
  postal: string;
  building: string | null;
};

let cached: { token: string; expiresAt: number } | null = null;

export function isOneMapConfigured(): boolean {
  return Boolean(process.env.ONEMAP_EMAIL && process.env.ONEMAP_PASSWORD);
}

async function getToken(): Promise<string> {
  if (cached && cached.expiresAt - Date.now() > 10 * 60_000) return cached.token;

  const res = await fetch(`${BASE}/api/auth/post/getToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: process.env.ONEMAP_EMAIL, password: process.env.ONEMAP_PASSWORD }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`OneMap sign-in failed (${res.status}).`);
  const body = (await res.json()) as { access_token?: string; expiry_timestamp?: string | number };
  if (!body.access_token) throw new Error("OneMap sign-in returned no token.");

  // expiry_timestamp is in seconds; fall back to 2 days if it's missing.
  const expirySeconds = Number(body.expiry_timestamp);
  cached = {
    token: body.access_token,
    expiresAt: Number.isFinite(expirySeconds) && expirySeconds > 0 ? expirySeconds * 1000 : Date.now() + 2 * 86_400_000,
  };
  return cached.token;
}

const titleCase = (value: string) =>
  value.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());

/** Addresses for a 6-digit postal code; empty when there are none. */
export async function lookupPostalCode(postal: string): Promise<OneMapAddress[]> {
  if (!/^\d{6}$/.test(postal)) return [];

  const search = async (token: string) =>
    fetch(
      `${BASE}/api/common/elastic/search?searchVal=${postal}&returnGeom=N&getAddrDetails=Y&pageNum=1`,
      { headers: { Authorization: token }, next: { revalidate: 86_400 } }
    );

  let res = await search(await getToken());
  if (res.status === 401) {
    // Token revoked or expired early — sign in again once.
    cached = null;
    res = await search(await getToken());
  }
  if (!res.ok) throw new Error(`OneMap search failed (${res.status}).`);

  const body = (await res.json()) as {
    results?: { BLK_NO?: string; ROAD_NAME?: string; BUILDING?: string; POSTAL?: string }[];
  };

  const seen = new Set<string>();
  const out: OneMapAddress[] = [];
  for (const r of body.results ?? []) {
    if (r.POSTAL !== postal) continue;
    const blk = r.BLK_NO && r.BLK_NO !== "NIL" ? r.BLK_NO : "";
    const road = r.ROAD_NAME && r.ROAD_NAME !== "NIL" ? titleCase(r.ROAD_NAME) : "";
    const building = r.BUILDING && r.BUILDING !== "NIL" ? titleCase(r.BUILDING) : null;
    const street = [blk && /^\d/.test(blk) ? `Blk ${blk}` : blk, road].filter(Boolean).join(" ");
    const label = [street, building, `Singapore ${postal}`].filter(Boolean).join(", ");
    if (!street || seen.has(label)) continue;
    seen.add(label);
    out.push({ label, postal, building });
  }
  return out.slice(0, 5);
}
