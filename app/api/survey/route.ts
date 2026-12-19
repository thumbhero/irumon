import { NextResponse } from "next/server";
import { checkRequest } from "@/lib/guard";
import { readSession } from "@/lib/session";
import { clearSurvey, hasStore, readSurvey, saveSurvey } from "@/lib/store";
import { SURVEY, cleanAnswers } from "@/lib/survey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Save (or update) this parent's answers. Keyed by account when signed in, otherwise by a
// random id kept on the phone, so answering again replaces the earlier answer.
export async function POST(req: Request) {
  const denied = await checkRequest(req, { open: true });
  if (denied) return NextResponse.json({ error: denied }, { status: 429 });
  if (!hasStore()) return NextResponse.json({ error: "いまは保存できません" }, { status: 503 });
  const body = await req.json().catch(() => null);
  const answers = cleanAnswers(body?.answers);
  if (!Object.keys(answers).length) return NextResponse.json({ error: "ひとつ以上 えらんでください" }, { status: 400 });
  const uid = readSession(req);
  const device = typeof body?.device === "string" && /^[a-f0-9]{32}$/.test(body.device) ? body.device : null;
  const who = uid ? `u:${uid}` : device ? `d:${device}` : null;
  if (!who) return NextResponse.json({ error: "リクエストが不正です" }, { status: 400 });
  try {
    await saveSurvey(who, answers);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "保存に失敗しました" }, { status: 502 });
  }
}

// Owner only: totals per option. Individual answers are never returned.
export async function GET(req: Request) {
  const admin = process.env.ADMIN_CODE;
  if (!admin || req.headers.get("x-admin-code") !== admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!hasStore()) return NextResponse.json({ responses: 0, totals: {} });
  const all = await readSurvey();
  const totals: Record<string, Record<string, number>> = {};
  for (const q of SURVEY) totals[q.id] = Object.fromEntries(q.options.map((o) => [o.id, 0]));
  for (const r of all) for (const [q, opts] of Object.entries(r.answers || {})) for (const o of opts) if (totals[q]?.[o] !== undefined) totals[q][o]++;
  return NextResponse.json({ responses: all.length, totals });
}

// Owner only: delete every answer (after the course ends).
export async function DELETE(req: Request) {
  const admin = process.env.ADMIN_CODE;
  if (!admin || req.headers.get("x-admin-code") !== admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (hasStore()) await clearSurvey();
  return NextResponse.json({ ok: true });
}
