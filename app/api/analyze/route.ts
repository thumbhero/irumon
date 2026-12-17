import { NextResponse } from "next/server";
import { ANALYZE_PROMPT, parseAnalysis } from "@/lib/prompts";
import { analyzeWithClaude } from "@/lib/providers";
import { checkRequest, readImage } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = checkRequest(req);
  if (denied) return NextResponse.json({ error: denied }, { status: 429 });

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
    return NextResponse.json({ error: "顔の分析に失敗しました。もう一度試してください" }, { status: 502 });
  }
}
