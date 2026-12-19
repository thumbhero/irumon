// LINE Login (OpenID Connect). We ask only for "openid": LINE returns an internal user id,
// no name, photo or email.
const AUTH = () => process.env.LINE_AUTH_URL || "https://access.line.me/oauth2/v2.1/authorize";
const API = () => process.env.LINE_API_URL || "https://api.line.me/oauth2/v2.1";

export const appOrigin = (req: Request) => (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
export const callbackUrl = (req: Request) => `${appOrigin(req)}/api/auth/line/callback`;

export function authorizeUrl(req: Request, state: string, nonce: string) {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINE_CHANNEL_ID!.trim(),
    redirect_uri: callbackUrl(req),
    state, nonce,
    scope: "openid",
  });
  return `${AUTH()}?${q}`;
}

// Exchange the code and verify the ID token with LINE. Returns LINE's user id ("sub").
export async function lineUserId(req: Request, code: string, nonce: string): Promise<string> {
  const id = process.env.LINE_CHANNEL_ID!.trim(), secret = process.env.LINE_CHANNEL_SECRET!.trim();
  const tok = await fetch(`${API()}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: callbackUrl(req), client_id: id, client_secret: secret }),
  });
  if (!tok.ok) throw new Error(`LINE token ${tok.status}`);
  const { id_token } = await tok.json();
  const ver = await fetch(`${API()}/verify`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token, client_id: id, nonce }),
  });
  if (!ver.ok) throw new Error(`LINE verify ${ver.status}`);
  const claims = await ver.json();
  if (typeof claims.sub !== "string" || !claims.sub) throw new Error("LINE: no sub");
  return claims.sub;
}
