import { NextResponse } from "next/server";
import { hasStore, listEntries } from "@/lib/store";
import { hasMedia } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public, read-only: approved characters, newest first.
export async function GET() {
  const enabled = hasStore() && hasMedia();
  if (!enabled) return NextResponse.json({ enabled, items: [] });
  try {
    const items = (await listEntries("approved", 48)).map((e) => ({
      id: e.id, name: e.name, object: e.object, finish: e.finish, photoUrl: e.photoUrl, toyUrl: e.toyUrl,
    }));
    return NextResponse.json({ enabled, items }, { headers: { "cache-control": "s-maxage=30, stale-while-revalidate=300" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ enabled, items: [] });
  }
}
