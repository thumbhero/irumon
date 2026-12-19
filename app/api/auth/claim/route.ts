import { NextResponse } from "next/server";
import { cookie, makeSession, SESSION } from "@/lib/session";
import { hasStore, takeHandoff } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The Home Screen app picks up the login it started (by its own random request id).
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const rid = typeof body?.rid === "string" && /^[a-f0-9]{32}$/.test(body.rid) ? body.rid : "";
  if (!rid || !hasStore()) return NextResponse.json({ ok: false }, { status: 400 });
  const uid = await takeHandoff(rid);
  if (!uid) return NextResponse.json({ ok: false }); // not finished yet
  const s = makeSession(uid);
  const r = NextResponse.json({ ok: true });
  r.headers.append("set-cookie", cookie(SESSION, s.value, s.maxAge));
  return r;
}
