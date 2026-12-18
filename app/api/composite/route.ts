import { NextResponse } from "next/server";
import { buildCompositePrompt, closestRatio, type Analysis } from "@/lib/prompts";
import { generateImage, UpstreamError } from "@/lib/providers";
import { checkRequest, readImage } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 120;

// Puts the generated toy back into the user's original photo.
export async function POST(req: Request) {
  const denied = checkRequest(req);
  if (denied) return NextResponse.json({ error: denied }, { status: 429 });

  const body = await req.json().catch(() => null);
  const photo = readImage(body);
  const toy = readImage({ image: body?.toy, mime: body?.toyMime });
  const a = body?.analysis as Analysis | undefined;
  if (!photo || !toy || !a || typeof a.objectEn !== "string") {
    return NextResponse.json({ error: "リクエストが不正です" }, { status: 400 });
  }
  const w = Number(body.width), h = Number(body.height);
  const aspectRatio = w > 0 && h > 0 ? closestRatio(w, h) : undefined;

  try {
    const out = await generateImage([photo, toy], buildCompositePrompt(a), { aspectRatio });
    return NextResponse.json({ image: `data:${out.mime};base64,${out.b64}` });
  } catch (e) {
    console.error(e);
    const detail = e instanceof UpstreamError ? e.reason : "不明なエラー";
    return NextResponse.json({ error: "写真への合成に失敗しました", detail }, { status: 502 });
  }
}
