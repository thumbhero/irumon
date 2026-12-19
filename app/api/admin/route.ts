import { NextResponse } from "next/server";
import { approveEntry, getEntry, hasStore, listEntries, removeEntry, storageEnvNames } from "@/lib/store";
import { deleteImages } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const admin = process.env.ADMIN_CODE;
  return !!admin && req.headers.get("x-admin-code") === admin;
}

// Owner only: list pending or approved entries.
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "管理コードが違います" }, { status: 401 });
  if (!hasStore()) {
    const names = storageEnvNames();
    return NextResponse.json(
      { error: `Upstash Redis が未接続です（見つかった変数: ${names.length ? names.join(", ") : "なし"}）` },
      { status: 503 },
    );
  }
  const status = new URL(req.url).searchParams.get("status") === "approved" ? "approved" : "pending";
  return NextResponse.json({ items: await listEntries(status, 100) });
}

// Owner only: { id, action: "approve" | "remove" }. "remove" also deletes the images.
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "管理コードが違います" }, { status: 401 });
  if (!hasStore()) return NextResponse.json({ error: "Upstash Redis が未接続です" }, { status: 503 });
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const e = id ? await getEntry(id) : null;
  if (!e) return NextResponse.json({ error: "見つかりません" }, { status: 404 });
  try {
    if (body.action === "approve") await approveEntry(e);
    else if (body.action === "remove") {
      await removeEntry(e.id);
      await deleteImages([e.photoUrl, e.toyUrl]);
    } else return NextResponse.json({ error: "不明な操作です" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "処理に失敗しました" }, { status: 502 });
  }
}
