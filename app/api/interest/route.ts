import { NextResponse } from "next/server";
import { checkRequest } from "@/lib/guard";
import { hasStore, readInterest, recordInterest } from "@/lib/store";

export const runtime = "nodejs";

const INTEREST_OPTIONS = ["sticker", "acrylic", "plush", "kit", "trade"] as const;

// Visitor says which physical product they'd want.
export async function POST(req: Request) {
  const denied = await checkRequest(req, { open: true });
  if (denied) return NextResponse.json({ error: denied }, { status: 429 });
  const body = await req.json().catch(() => null);
  const options = Array.isArray(body?.options)
    ? body.options.filter((o: unknown) => INTEREST_OPTIONS.includes(o as never)).slice(0, 5)
    : [];
  if (options.length === 0) return NextResponse.json({ error: "選択してください" }, { status: 400 });
  const raw = typeof body.email === "string" ? body.email.trim().slice(0, 200) : "";
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : undefined;
  const object = typeof body.object === "string" ? body.object.slice(0, 40) : undefined;
  try {
    await recordInterest({ options, email, object });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "保存に失敗しました" }, { status: 502 });
  }
}

// Owner-only summary: GET /api/interest with header x-admin-code: <ADMIN_CODE>
export async function GET(req: Request) {
  const admin = process.env.ADMIN_CODE;
  const given = req.headers.get("x-admin-code") || new URL(req.url).searchParams.get("code");
  if (!admin || given !== admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!hasStore()) return NextResponse.json({ store: false, note: "Upstash Redis が未接続です。Vercel の Logs で IRUMON_INTEREST を検索してください。" });
  return NextResponse.json({ store: true, ...(await readInterest()) });
}
