// Basic protection so a public URL doesn't burn through your API budget.
// - ACCESS_CODE: if set, every request must send the same code (x-access-code header).
// - RATE_LIMIT_PER_HOUR: best-effort, in-memory, per IP and per server instance.
//   On serverless hosts each instance has its own memory, so treat this as a speed bump;
//   use a shared store (e.g. Upstash Redis) for a real limit.

const hits = new Map<string, number[]>();

export function checkRequest(req: Request): string | null {
  const code = process.env.ACCESS_CODE;
  if (code && req.headers.get("x-access-code") !== code) return "アクセスコードが違います";

  const limit = Number(process.env.RATE_LIMIT_PER_HOUR || 30);
  if (limit > 0) {
    const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
    if (list.length >= limit) return "使いすぎです。少し時間をおいてから試してください";
    list.push(now);
    hits.set(ip, list);
  }
  return null;
}

const MAX_B64 = 6 * 1024 * 1024; // ~4.5 MB image

export function readImage(body: unknown): { b64: string; mime: string } | null {
  if (!body || typeof body !== "object") return null;
  const { image, mime } = body as { image?: unknown; mime?: unknown };
  if (typeof image !== "string" || image.length === 0 || image.length > MAX_B64) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(image)) return null;
  const m = typeof mime === "string" && /^image\/(jpeg|png|webp)$/.test(mime) ? mime : "image/jpeg";
  return { b64: image, mime: m };
}
