import { NextResponse } from "next/server";
import { getApiAuthUser } from "@/lib/auth";
import { isOneMapConfigured, lookupPostalCode } from "@/lib/onemap";

// ─── GET /api/address?postal=560123 — postal code → addresses ───────────────
// Signed-in users only: the OneMap account is ours, not a public proxy.
export async function GET(request: Request) {
  const caller = await getApiAuthUser();
  if (!caller) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!isOneMapConfigured()) {
    return NextResponse.json({ error: "Postal code lookup isn't set up yet." }, { status: 501 });
  }

  const postal = new URL(request.url).searchParams.get("postal")?.trim() ?? "";
  if (!/^\d{6}$/.test(postal)) {
    return NextResponse.json({ error: "A Singapore postal code is 6 digits." }, { status: 400 });
  }

  try {
    return NextResponse.json({ addresses: await lookupPostalCode(postal) });
  } catch (err) {
    console.error("[address] OneMap lookup failed:", err);
    return NextResponse.json({ error: "Couldn't reach OneMap. Type the address instead." }, { status: 502 });
  }
}
