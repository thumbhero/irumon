import { NextResponse } from "next/server";
import { getScenes } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: { scenes: { sticker: url, ... } } — only the ones the owner has generated.
export async function GET() {
  try {
    return NextResponse.json({ scenes: await getScenes() }, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=600" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ scenes: {} });
  }
}
