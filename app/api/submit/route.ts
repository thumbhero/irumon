import { NextResponse } from "next/server";
import { checkRequest, readImage } from "@/lib/guard";
import { hasStore, addEntry } from "@/lib/store";
import { hasMedia, saveImage } from "@/lib/media";
import { BLOCKING_RISKS, RISK_TYPES, parseRisks } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const types = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((t): t is string => (RISK_TYPES as readonly string[]).includes(t as string)))] : [];

// Uploads are re-encoded in the browser, which drops EXIF (GPS, camera). Refuse anything that still carries it.
function hasExif(b64: string) {
  const head = Buffer.from(b64.slice(0, 90000), "base64");
  return head.includes(Buffer.from("Exif\0\0", "binary"));
}

// A visitor asks to add their character to the public gallery. It stays hidden until the owner approves it.
export async function POST(req: Request) {
  if (!hasStore() || !hasMedia()) return NextResponse.json({ error: "図鑑はまだ準備中です" }, { status: 503 });
  const denied = checkRequest(req);
  if (denied) return NextResponse.json({ error: denied }, { status: 429 });

  const body = await req.json().catch(() => null);
  const photo = readImage({ image: body?.photo, mime: "image/jpeg" });
  const toy = readImage({ image: body?.toy, mime: "image/jpeg" });
  const name = str(body?.name, 30);
  if (!photo || !toy || !name || body?.consent !== true) {
    return NextResponse.json({ error: "リクエストが不正です" }, { status: 400 });
  }
  if (hasExif(photo.b64) || hasExif(toy.b64)) {
    return NextResponse.json({ error: "位置情報つきの画像は受け付けられません" }, { status: 400 });
  }
  // Only risks inside the published crop matter; the rest was cropped away.
  const inside = parseRisks(body.risks).filter((r) => r.inFaceBox).map((r) => r.type);
  if (inside.some((t) => BLOCKING_RISKS.includes(t))) {
    return NextResponse.json({ error: "人の顔や子どもが写っている写真は図鑑に載せられません" }, { status: 422 });
  }
  const id = crypto.randomUUID();
  try {
    const [photoUrl, toyUrl] = await Promise.all([
      saveImage("gallery", `${id}-photo`, photo.b64, photo.mime),
      saveImage("gallery", `${id}-toy`, toy.b64, toy.mime),
    ]);
    await addEntry({
      id, name, photoUrl, toyUrl,
      object: str(body.object, 40),
      personality: str(body.personality, 120),
      catchphrase: str(body.catchphrase, 40),
      finish: str(body.finish, 20),
      createdAt: new Date().toISOString(),
      status: "pending",
      warnings: [...new Set(inside)].filter((t) => !types(body.blurred).includes(t)),
      blurred: types(body.blurred),
      excluded: types(body.excluded),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "送信に失敗しました。もう一度試してください" }, { status: 502 });
  }
}
