import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authReady, cookie } from "@/lib/session";
import { appOrigin, authorizeUrl } from "@/lib/line";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Start LINE Login.
export async function GET(req: Request) {
  if (!authReady()) return NextResponse.redirect(`${appOrigin(req)}/#me`);
  const state = randomBytes(16).toString("hex"), nonce = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(req, state, nonce));
  res.headers.append("set-cookie", cookie("irumon_oauth", `${state}.${nonce}`, 600));
  return res;
}
