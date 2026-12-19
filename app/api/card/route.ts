import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { LOGIN_REQUIRED, checkRequest, readImage } from "@/lib/guard";
import { addCard, getCard, hasStore } from "@/lib/store";
import { hasMedia, saveImage } from "@/lib/media";
import { stripB64 } from "@/lib/metadata";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ABC = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newId = () => [...randomBytes(10)].map((b) => ABC[b % ABC.length]).join("");
const CARD_ID = /^[A-Za-z0-9]{10}$/;

// Make a shareable card for a character. Only the character image is stored, never the original photo.
export async function POST(req: Request) {
  if (!hasStore() || !hasMedia()) return NextResponse.json({ error: "カードはまだ準備中です" }, { status: 503 });
  const denied = await checkRequest(req);
  if (denied) return NextResponse.json({ error: denied, login: denied === LOGIN_REQUIRED }, { status: denied === LOGIN_REQUIRED ? 401 : 429 });
  const body = await req.json().catch(() => null);
  const toy = readImage({ image: body?.toy, mime: "image/jpeg" });
  const name = str(body?.name, 30);
  if (!toy || !name) return NextResponse.json({ error: "リクエストが不正です" }, { status: 400 });
  const id = newId();
  try {
    const toyUrl = await saveImage("cards", id, stripB64(toy.b64), "image/jpeg");
    const card = {
      id, name, toyUrl,
      object: str(body.object, 60),
      catchphrase: str(body.catchphrase, 60),
      finish: str(body.finish, 20),
      createdAt: new Date().toISOString(),
    };
    await addCard(card);
    return NextResponse.json({ card });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "カードを作れませんでした" }, { status: 502 });
  }
}

// Public: read one card by id (someone scanned its QR code).
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!CARD_ID.test(id)) return NextResponse.json({ error: "カードが見つかりません" }, { status: 404 });
  const card = hasStore() ? await getCard(id).catch(() => null) : null;
  if (!card) return NextResponse.json({ error: "カードが見つかりません" }, { status: 404 });
  return NextResponse.json({ card }, { headers: { "cache-control": "public, s-maxage=3600" } });
}
