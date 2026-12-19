import { NextResponse } from "next/server";
import { authReady, cookie, makeSession, SESSION } from "@/lib/session";
import { appOrigin, lineUserId } from "@/lib/line";
import { hasStore, userForLine } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// LINE sends the parent back here after they approve.
export async function GET(req: Request) {
  const back = (q: string) => {
    const r = NextResponse.redirect(`${appOrigin(req)}/?${q}#me`);
    r.headers.append("set-cookie", cookie("irumon_oauth", "", 0));
    return r;
  };
  if (!authReady() || !hasStore()) return back("login=unavailable");
  const u = new URL(req.url);
  const code = u.searchParams.get("code"), state = u.searchParams.get("state");
  const saved = (req.headers.get("cookie") || "").match(/(?:^|;\s*)irumon_oauth=([a-f0-9]+)\.([a-f0-9]+)/);
  if (u.searchParams.get("error") || !code || !state || !saved || saved[1] !== state) return back("login=cancel");
  try {
    const uid = await userForLine(await lineUserId(req, code, saved[2]));
    const s = makeSession(uid);
    const r = back("login=ok");
    r.headers.append("set-cookie", cookie(SESSION, s.value, s.maxAge));
    return r;
  } catch (e) {
    console.error(e);
    return back("login=error");
  }
}
