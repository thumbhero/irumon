import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authReady, cookie } from "@/lib/session";
import { appOrigin, authorizeUrl } from "@/lib/line";
import { hasStore, putOauth } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RID = /^[a-f0-9]{32}$/;

// Start LINE Login. With ?rid=… (Home Screen app) the result is handed off by request id
// instead of a cookie, because the app and the login sheet don't share cookies.
export async function GET(req: Request) {
  if (!authReady() || !hasStore()) return NextResponse.redirect(`${appOrigin(req)}/#me`);
  const state = randomBytes(16).toString("hex"), nonce = randomBytes(16).toString("hex");
  const rid = new URL(req.url).searchParams.get("rid") || "";
  if (RID.test(rid)) {
    await putOauth(state, { nonce, rid });
    return NextResponse.redirect(authorizeUrl(req, state, nonce));
  }
  const res = NextResponse.redirect(authorizeUrl(req, state, nonce));
  res.headers.append("set-cookie", cookie("irumon_oauth", `${state}.${nonce}`, 600));
  return res;
}
