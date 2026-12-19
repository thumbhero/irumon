import { NextResponse } from "next/server";
import { authReady, cookie, readSession, SESSION } from "@/lib/session";
import { deleteUser, getCard, getUserData, hasStore, quotaToday, removeCard, setUserData } from "@/lib/store";
import { deleteImages, deletePrefix, hasMedia, saveImage } from "@/lib/media";
import { dailyLimit } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const url = (v: unknown) => (typeof v === "string" && /^(https:\/\/|http:\/\/localhost[:/]|\/examples\/)/.test(v) && v.length < 600 ? v : "");
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(100000, Math.round(v))) : 0);
const CARD = /^[A-Za-z0-9]{10}$/;

function card(c: unknown) {
  if (!c || typeof c !== "object") return undefined;
  const o = c as Record<string, unknown>;
  if (typeof o.id !== "string" || !CARD.test(o.id) || !url(o.toyUrl)) return undefined;
  return { id: o.id, name: str(o.name, 30), object: str(o.object, 60), catchphrase: str(o.catchphrase, 60), finish: str(o.finish, 20), toyUrl: url(o.toyUrl), createdAt: str(o.createdAt, 40) };
}

// Keeps only known fields. Uploads inline thumbnails (data: URLs) to Blob.
async function cleanMine(uid: string, list: unknown): Promise<unknown[]> {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list.slice(0, 60)) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as Record<string, unknown>;
    const id = str(m.id, 64);
    if (!id) continue;
    let toy = url(m.toy);
    const d = typeof m.toy === "string" ? m.toy.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/) : null;
    if (!toy && d && d[2].length < 400_000 && hasMedia()) {
      toy = await saveImage(`users/${uid}`, `mine-${id.replace(/[^a-zA-Z0-9-]/g, "")}`, d[2], `image/${d[1]}`);
    }
    if (!toy) continue;
    out.push({ id, toy, name: str(m.name, 30), object: str(m.object, 60), catchphrase: str(m.catchphrase, 60), finish: str(m.finish, 20), at: str(m.at, 40), xp: num(m.xp), card: card(m.card) });
  }
  return out;
}

function cleanFriends(list: unknown): unknown[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 100).map((f) => {
    const c = card(f);
    return c ? { ...c, addedAt: str((f as Record<string, unknown>).addedAt, 40) } : null;
  }).filter(Boolean);
}

// Who am I + my saved data.
export async function GET(req: Request) {
  const uid = hasStore() ? readSession(req) : null;
  if (!uid) return NextResponse.json({ loginAvailable: authReady() && hasStore(), user: null });
  const data = await getUserData(uid);
  if (!data) return NextResponse.json({ loginAvailable: true, user: null });
  return NextResponse.json({
    loginAvailable: true,
    user: { limit: dailyLimit(), usedToday: await quotaToday(uid) },
    data: { mine: data.mine, friends: data.friends, updatedAt: data.updatedAt },
  });
}

// Save the (already merged) lists from this phone.
export async function PUT(req: Request) {
  const uid = hasStore() ? readSession(req) : null;
  if (!uid) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const prev = await getUserData(uid);
  if (!prev) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
  try {
    const mine = await cleanMine(uid, body?.mine);
    const friends = cleanFriends(body?.friends);
    const updatedAt = new Date().toISOString();
    await setUserData(uid, { ...prev, mine, friends, updatedAt });
    return NextResponse.json({ mine, friends, updatedAt });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "保存できませんでした" }, { status: 502 });
  }
}

// Delete the account and everything saved for it.
export async function DELETE(req: Request) {
  const uid = hasStore() ? readSession(req) : null;
  if (!uid) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
  try {
    // Cards this account made (shared by QR) are removed too.
    const data = await getUserData(uid);
    const ids = ((data?.mine || []) as { card?: { id?: string } }[]).map((m) => m.card?.id).filter((x): x is string => !!x && CARD.test(x));
    for (const id of ids) {
      const c = await getCard(id);
      if (c) { await removeCard(id); if (hasMedia()) await deleteImages([c.toyUrl]).catch(() => {}); }
    }
    if (hasMedia()) await deletePrefix(`users/${uid}/`);
    await deleteUser(uid);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "削除できませんでした" }, { status: 502 });
  }
  const r = NextResponse.json({ ok: true });
  r.headers.append("set-cookie", cookie(SESSION, "", 0));
  return r;
}
