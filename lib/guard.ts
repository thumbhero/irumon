// Basic protection so a public URL doesn't burn through your API budget.
// - ACCESS_CODE: if set, every request must send the same code (x-access-code header).
// - RATE_LIMIT_PER_HOUR: best-effort, in-memory, per IP and per server instance.
//   On serverless hosts each instance has its own memory, so treat this as a speed bump;
//   use a shared store (e.g. Upstash Redis) for a real limit.

const hits = new Map<string, number[]>();

import { authReady, readSession } from "@/lib/session";
import { hasStore, quotaToday, useQuota } from "@/lib/store";

export const dailyLimit = () => Number(process.env.DAILY_LIMIT_PER_USER || 10);

export const LOGIN_REQUIRED = "保護者の方のLINEログインが必要です";

// Once LINE login is set up, making characters requires a signed-in parent (no access code).
// Before that, the old ACCESS_CODE check applies. `open` skips both (e.g. the goods survey).
// `costly` marks a character generation, which counts toward the account's daily limit.
export async function checkRequest(req: Request, opts: { costly?: boolean; open?: boolean } = {}): Promise<string | null> {
  const uid = hasStore() ? readSession(req) : null;
  if (opts.open) {
    // no sign-in or code needed; rate limit below still applies
  } else if (uid) {
    if (opts.costly && (await quotaToday(uid)) >= dailyLimit()) return `きょうは ${dailyLimit()} 体まで。また あした あそぼう`;
  } else if (authReady() && hasStore()) {
    return LOGIN_REQUIRED;
  } else {
    const code = process.env.ACCESS_CODE;
    if (code && req.headers.get("x-access-code") !== code) return "アクセスコードが違います";
  }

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

// Call after a successful generation so failures don't use up the day's allowance.
export async function countGeneration(req: Request) {
  const uid = readSession(req);
  if (uid && hasStore()) await useQuota(uid).catch(() => {});
}
