import { NextResponse } from "next/server";
import { cookie, SESSION } from "@/lib/session";

export const runtime = "nodejs";

export async function POST() {
  const r = NextResponse.json({ ok: true });
  r.headers.append("set-cookie", cookie(SESSION, "", 0));
  return r;
}
