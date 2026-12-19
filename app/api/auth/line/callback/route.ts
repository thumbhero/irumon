import { NextResponse } from "next/server";
import { authReady, cookie, makeSession, SESSION } from "@/lib/session";
import { appOrigin, lineUserId } from "@/lib/line";
import { hasStore, putHandoff, takeOauth, userForLine } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (title: string, body: string, href?: string) => new NextResponse(
  `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>いるモン</title>
<style>body{font-family:system-ui,"Hiragino Sans",sans-serif;background:#fff8ea;color:#1f4846;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}
img{width:200px}h1{font-size:24px;margin:16px 0 8px}p{line-height:1.7;margin:0 0 20px}a{display:inline-block;background:#e97d32;color:#fff;font-weight:800;text-decoration:none;padding:14px 26px;border-radius:99px}</style></head>
<body><main><img src="/logo.png" alt="いるモン"><h1>${title}</h1><p>${body}</p>${href ? `<a href="${href}">いるモンを ひらく</a>` : `<div style="font-size:56px">🏠</div>`}</main></body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
);

// LINE sends the parent back here after they approve.
export async function GET(req: Request) {
  const back = (q: string) => {
    const r = NextResponse.redirect(`${appOrigin(req)}/?${q}#me`);
    r.headers.append("set-cookie", cookie("irumon_oauth", "", 0));
    return r;
  };
  if (!authReady() || !hasStore()) return back("login=unavailable");
  const u = new URL(req.url);
  const code = u.searchParams.get("code"), state = u.searchParams.get("state");
  if (u.searchParams.get("error") || !code || !state) return back("login=cancel");

  // Home Screen app flow: state was saved on the server together with the app's request id.
  const parked = await takeOauth(state).catch(() => null);
  if (parked) {
    try {
      await putHandoff(parked.rid, await userForLine(await lineUserId(req, code, parked.nonce)));
      return page("ログインできました！", "このブラウザは とじて、<b>ホーム画面の いるモン</b>に もどってください。<br>もどると 自動で ログインされます。");
    } catch (e) {
      console.error(e);
      return page("ログインできませんでした", "ホーム画面の いるモンに もどって、もう一度 ためしてください。");
    }
  }

  // Browser flow: state is bound to this browser by a short-lived cookie.
  const saved = (req.headers.get("cookie") || "").match(/(?:^|;\s*)irumon_oauth=([a-f0-9]+)\.([a-f0-9]+)/);
  if (!saved || saved[1] !== state) return back("login=cancel");
  try {
    const uid = await userForLine(await lineUserId(req, code, saved[2]));
    const s = makeSession(uid);
    const r = back("login=ok");
    r.headers.append("set-cookie", cookie(SESSION, s.value, s.maxAge));
    return r;
  } catch (e) {
    console.error(e);
    return back("login=error");
  }
}
