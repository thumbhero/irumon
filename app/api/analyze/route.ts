import { NextResponse } from "next/server";
import { ANALYZE_PROMPT, parseAnalysis } from "@/lib/prompts";
import { analyzeWithClaude, UpstreamError } from "@/lib/providers";
import { LOGIN_REQUIRED, checkRequest, readImage } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = await checkRequest(req);
  if (denied) return NextResponse.json({ error: denied, login: denied === LOGIN_REQUIRED }, { status: denied === LOGIN_REQUIRED ? 401 : 429 });

  const img = readImage(await req.json().catch(() => null));
  if (!img) return NextResponse.json({ error: "画像が読み取れませんでした" }, { status: 400 });

  try {
    const text = await analyzeWithClaude(img, ANALYZE_PROMPT);
    const analysis = parseAnalysis(text);
    if (analysis.isHumanFace && process.env.ALLOW_HUMAN_FACES !== "true") {
      return NextResponse.json(
        { error: "人の顔ではなく、モノの中に隠れている顔を撮ってください" },
        { status: 422 },
      );
    }
    return NextResponse.json({ analysis });
  } catch (e) {
    console.error(e);
    const detail = e instanceof UpstreamError ? e.reason : e instanceof SyntaxError || (e as Error)?.message === "no JSON in model output" ? "応答の解析に失敗" : "不明なエラー";
    return NextResponse.json({ error: "顔の分析に失敗しました。もう一度試してください", detail }, { status: 502 });
  }
}
