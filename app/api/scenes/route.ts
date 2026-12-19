import { NextResponse } from "next/server";
import { getScenes } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public, read-only: the fixed example photos for the goods section (made once, never regenerated).
export async function GET() {
  try {
    return NextResponse.json({ scenes: await getScenes() }, { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ scenes: {} });
  }
}
