// Calls to Anthropic (vision analysis) and to the image model (Gemini or OpenAI).
// Plain fetch, no SDKs, so model names and endpoints are easy to change via env.

type Img = { b64: string; mime: string };

function need(name: string): string {
  const v = (process.env[name] || "").trim();
  if (!v) throw new UpstreamError(`環境変数 ${name} が未設定`, `${name} が設定されていません`);
  return v;
}

// Error with a short, secret-free reason that is safe to show in the UI.
export class UpstreamError extends Error {
  constructor(public reason: string, message?: string) {
    super(message || reason);
  }
}

async function fail(service: string, res: Response): Promise<never> {
  const text = await res.text();
  let detail = "";
  try {
    const j = JSON.parse(text);
    detail = j?.error?.type || j?.error?.status || j?.error?.code || "";
    const msg = j?.error?.message;
    if (typeof msg === "string") detail = `${detail} ${msg}`.trim();
  } catch {}
  detail = detail.replace(/(sk|AIza)[-_A-Za-z0-9]{8,}/g, "***").slice(0, 160);
  throw new UpstreamError(`${service} ${res.status}${detail ? ": " + detail : ""}`, `${service} ${res.status}: ${text.slice(0, 300)}`);
}

export async function analyzeWithClaude(img: Img, prompt: string): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": need("ANTHROPIC_API_KEY"),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 1500,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: img.mime, data: img.b64 } },
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!res.ok) await fail("Anthropic", res);
  const j = await res.json();
  return (j.content || [])
    .filter((c: { type: string }) => c.type === "text")
    .map((c: { text: string }) => c.text)
    .join("");
}

export type ImageOpts = { aspectRatio?: string };

async function geminiCall(imgs: Img[], prompt: string, opts: ImageOpts, withAspect: boolean) {
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const generationConfig: Record<string, unknown> = { responseModalities: ["IMAGE"] };
  if (withAspect && opts.aspectRatio) generationConfig.imageConfig = { aspectRatio: opts.aspectRatio };
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": need("GEMINI_API_KEY") },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            ...imgs.map((i) => ({ inline_data: { mime_type: i.mime, data: i.b64 } })),
            { text: prompt },
          ],
        },
      ],
      generationConfig,
    }),
  });
}

async function geminiImage(imgs: Img[], prompt: string, opts: ImageOpts): Promise<Img> {
  let res = await geminiCall(imgs, prompt, opts, true);
  // Some models reject imageConfig; retry once without it.
  if (res.status === 400 && opts.aspectRatio) res = await geminiCall(imgs, prompt, opts, false);
  if (!res.ok) await fail("Gemini", res);
  const j = await res.json();
  const parts = j.candidates?.[0]?.content?.parts || [];
  for (const p of parts) {
    const d = p.inlineData || p.inline_data;
    if (d?.data) return { b64: d.data, mime: d.mimeType || d.mime_type || "image/png" };
  }
  throw new UpstreamError("Gemini: 画像なし（安全フィルターの可能性）", `Gemini returned no image: ${JSON.stringify(j).slice(0, 300)}`);
}

const OPENAI_SIZES: Record<string, string> = { "1:1": "1024x1024", "2:3": "1024x1536", "3:4": "1024x1536", "4:5": "1024x1536", "9:16": "1024x1536", "3:2": "1536x1024", "4:3": "1536x1024", "5:4": "1536x1024", "16:9": "1536x1024" };

async function openaiImage(imgs: Img[], prompt: string, opts: ImageOpts): Promise<Img> {
  const form = new FormData();
  form.append("model", process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-flare");
  form.append("prompt", prompt);
  form.append("size", OPENAI_SIZES[opts.aspectRatio || "1:1"] || "1024x1024");
  imgs.forEach((img, i) =>
    form.append("image[]", new Blob([Buffer.from(img.b64, "base64")], { type: img.mime }), `ref${i}.png`),
  );
  const res = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${need("OPENAI_API_KEY")}` },
    body: form,
  });
  if (!res.ok) await fail("OpenAI", res);
  const j = await res.json();
  const b64 = j.data?.[0]?.b64_json;
  if (!b64) throw new UpstreamError("OpenAI: 画像なし");
  return { b64, mime: "image/png" };
}

export async function generateImage(imgs: Img | Img[], prompt: string, opts: ImageOpts = {}): Promise<Img> {
  const list = Array.isArray(imgs) ? imgs : [imgs];
  const p = (process.env.IMAGE_PROVIDER || "gemini").toLowerCase();
  return p === "openai" ? openaiImage(list, prompt, opts) : geminiImage(list, prompt, opts);
}
