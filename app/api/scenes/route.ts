import { NextResponse } from "next/server";
import { getScenes, hasStore, setScene } from "@/lib/store";
import { hasMedia, saveImage } from "@/lib/media";
import { generateImage, UpstreamError } from "@/lib/providers";
import { SCENE_IDS, SCENES, scenePrompt, type SceneId } from "@/lib/scenes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// TEMPORARY: builds each example photo once (never regenerates an existing one), then lists them.
export async function GET(req: Request) {
  const scenes = await getScenes();
  const id = new URL(req.url).searchParams.get("make") as SceneId | null;
  if (!id || scenes[id]) return NextResponse.json({ scenes });
  if (!SCENE_IDS.includes(id)) return NextResponse.json({ error: "unknown" }, { status: 400 });
  if (!hasStore() || !hasMedia()) return NextResponse.json({ error: "no store" }, { status: 503 });
  try {
    const refs = await Promise.all(
      SCENES[id].refs.map(async (p) => {
        const r = await fetch(new URL(p, req.url));
        return { b64: Buffer.from(await r.arrayBuffer()).toString("base64"), mime: r.headers.get("content-type") || "image/jpeg" };
      }),
    );
    const img = await generateImage(refs, scenePrompt(id), { aspectRatio: "1:1" });
    const url = await saveImage("scenes", id, img.b64, img.mime);
    await setScene(id, url);
    return NextResponse.json({ scenes: { ...scenes, [id]: url } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e instanceof UpstreamError ? e.reason : "failed" }, { status: 502 });
  }
}
