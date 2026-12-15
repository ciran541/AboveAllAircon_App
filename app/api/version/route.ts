import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// ─── GET /api/version — which build is live ─────────────────────────────────
// BUILD_ID is fixed into each build, so a tab still running an older one can
// tell that it's behind. Nothing private: it's a commit id, or empty locally.
export function GET() {
  return NextResponse.json({ id: process.env.BUILD_ID || null }, { headers: { "Cache-Control": "no-store" } });
}
