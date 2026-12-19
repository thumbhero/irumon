import { NextResponse } from "next/server";
import { buildCharacterPrompt, isFinish, type Analysis } from "@/lib/prompts";
import { generateImage, UpstreamError } from "@/lib/providers";
import { LOGIN_REQUIRED, checkRequest, countGeneration, readImage } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const denied = await checkRequest(req, { costly: true });
  if (denied) return NextResponse.json({ error: denied, login: denied === LOGIN_REQUIRED }, { status: denied === LOGIN_REQUIRED ? 401 : 429 });

  const body = await req.json().catch(() => null);
  const img = readImage(body);
  const a = body?.analysis as Analysis | undefined;
  if (!img || !a || typeof a.objectEn !== "string") {
    return NextResponse.json({ error: "リクエストが不正です" }, { status: 400 });
  }
  if (a.isHumanFace && process.env.ALLOW_HUMAN_FACES !== "true") {
    return NextResponse.json({ error: "人の顔は使えません" }, { status: 422 });
  }
  if (typeof a.brandMarks !== "string") a.brandMarks = "none";
  const finish = isFinish(body.finish) ? body.finish : "figure";
  const prompt = buildCharacterPrompt(a, finish, body.variation === true);

  try {
    const out = await generateImage(img, prompt);
    await countGeneration(req);
    return NextResponse.json({ image: `data:${out.mime};base64,${out.b64}` });
  } catch (e) {
    console.error(e);
    const detail = e instanceof UpstreamError ? e.reason : e instanceof SyntaxError || (e as Error)?.message === "no JSON in model output" ? "応答の解析に失敗" : "不明なエラー";
    return NextResponse.json({ error: "キャラクターの生成に失敗しました。もう一度試してください", detail }, { status: 502 });
  }
}
