import { NextResponse } from "next/server";
import { checkRequest, readImage } from "@/lib/guard";
import { hasStore, addEntry } from "@/lib/store";
import { hasMedia, saveImage } from "@/lib/media";

export const runtime = "nodejs";
export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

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
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "送信に失敗しました。もう一度試してください" }, { status: 502 });
  }
}
