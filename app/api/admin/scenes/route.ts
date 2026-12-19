import { NextResponse } from "next/server";
import { getScenes, hasStore, setScene } from "@/lib/store";
import { deleteImages, hasMedia, saveImage } from "@/lib/media";
import { generateImage, UpstreamError } from "@/lib/providers";
import { SCENE_IDS, SCENES, scenePrompt, type SceneId } from "@/lib/scenes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(req: Request) {
  const admin = process.env.ADMIN_CODE;
  return !!admin && req.headers.get("x-admin-code") === admin;
}

// Owner only: { id } → generate that example photo with Gemini, store it, replace the old one.
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "管理コードが違います" }, { status: 401 });
  if (!hasStore() || !hasMedia()) return NextResponse.json({ error: "Redis と Blob の接続が必要です" }, { status: 503 });
  const body = await req.json().catch(() => null);
  const id = body?.id as SceneId;
  if (!SCENE_IDS.includes(id)) return NextResponse.json({ error: "不明なシーンです" }, { status: 400 });
  try {
    const refs = await Promise.all(
      SCENES[id].refs.map(async (p) => {
        const r = await fetch(new URL(p, req.url));
        if (!r.ok) throw new Error(`ref ${p} ${r.status}`);
        return { b64: Buffer.from(await r.arrayBuffer()).toString("base64"), mime: r.headers.get("content-type") || "image/jpeg" };
      }),
    );
    const img = await generateImage(refs, scenePrompt(id), { aspectRatio: "1:1" });
    const url = await saveImage("scenes", id, img.b64, img.mime);
    const old = (await getScenes())[id];
    await setScene(id, url);
    if (old) await deleteImages([old]).catch(() => {});
    return NextResponse.json({ url });
  } catch (e) {
    console.error(e);
    const reason = e instanceof UpstreamError ? e.reason : "生成に失敗しました";
    return NextResponse.json({ error: reason }, { status: 502 });
  }
}
