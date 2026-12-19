// Signed session cookie (no extra auth library). Holds only our own user id and an expiry.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION = "irumon_session";
const DAYS = 60;

const secret = () => (process.env.AUTH_SECRET || "").trim();
export const authReady = () => !!(secret() && process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET);

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function makeSession(uid: string): { value: string; maxAge: number } {
  const body = b64u(JSON.stringify({ uid, exp: Date.now() + DAYS * 864e5 }));
  return { value: `${body}.${sign(body)}`, maxAge: DAYS * 86400 };
}

export function readSession(req: Request): string | null {
  if (!secret()) return null;
  const raw = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${SESSION}=`));
  if (!raw) return null;
  const [body, sig] = raw.slice(SESSION.length + 1).split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof uid === "string" && Date.now() < exp ? uid : null;
  } catch {
    return null;
  }
}

export function cookie(name: string, value: string, maxAge: number) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
