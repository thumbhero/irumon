"use client";

import { useCallback, useEffect, useState } from "react";
import { SURVEY } from "@/lib/survey";
import { RISK_LABELS, type RiskType } from "@/lib/prompts";

type Entry = {
  id: string;
  name: string;
  object: string;
  personality: string;
  catchphrase: string;
  finish: string;
  photoUrl: string;
  toyUrl: string;
  createdAt: string;
  status: "pending" | "approved";
  warnings?: string[];
  blurred?: string[];
  excluded?: string[];
};

const label = (t: string) => RISK_LABELS[t as RiskType] || t;

// Owner-only review page: approve or delete gallery submissions.
export default function Admin() {
  const [code, setCode] = useState("");
  const [tab, setTab] = useState<"pending" | "approved">("pending");
  const [items, setItems] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    try { setCode(localStorage.getItem("irumon-admin") || ""); } catch {}
  }, []);

  const load = useCallback(async (c: string, t: string) => {
    if (!c) return;
    setError("");
    setItems(null);
    try {
      const r = await fetch(`/api/admin?status=${t}`, { headers: { "x-admin-code": c }, cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "読み込みに失敗しました");
      setItems(j.items);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { load(code, tab); }, [code, tab, load]);

  async function act(id: string, action: "approve" | "remove") {
    if (action === "remove" && !confirmRemove(id)) return;
    setBusy(id);
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-code": code },
        body: JSON.stringify({ id, action }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "失敗しました");
      setItems((v) => (v ? v.filter((x) => x.id !== id) : v));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      setPendingRemove(null);
    }
  }

  // two-tap delete instead of window.confirm (works everywhere)
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [svArm, setSvArm] = useState(false);
  async function clearSurveyAll() {
    if (!svArm) { setSvArm(true); return; }
    setSvArm(false);
    const r = await fetch("/api/survey", { method: "DELETE", headers: { "x-admin-code": code } });
    if (r.ok) setSurvey({ responses: 0, totals: {} });
  }
  const [survey, setSurvey] = useState<{ responses: number; totals: Record<string, Record<string, number>> } | null>(null);
  useEffect(() => {
    if (!code) return;
    fetch("/api/survey", { headers: { "x-admin-code": code }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then(setSurvey).catch(() => {});
  }, [code]);
  function confirmRemove(id: string) {
    if (pendingRemove === id) return true;
    setPendingRemove(id);
    return false;
  }

  return (
    <main className="wrap" style={{ paddingTop: 24 }}>
      <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>いるモン 図鑑の管理</h1>
      <details className="panel" style={{ marginBottom: 16 }}>
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>公開前チェックリスト</summary>
        <ul style={{ margin: "10px 0 0", paddingLeft: 20, lineHeight: 1.8 }}>
          <li>人の顔・子ども（反射や後ろ姿も）が写っていない</li>
          <li>名前・名札・住所・宛名・ナンバープレートが読めない</li>
          <li>PCやスマホの画面、書類、QRコードが読めない</li>
          <li>場所が特定できる景色や看板がない</li>
          <li>キャラが既存の有名キャラに似ていない／商標がそのまま出ていない</li>
          <li>不適切・攻撃的な内容がない</li>
        </ul>
        <p className="hint">自動チェックは見落とすことがあります。最後は目で確認してください。</p>
      </details>
      <label className="hint" htmlFor="admin">管理コード（ADMIN_CODE）</label>
      <input id="admin" type="password" value={code} autoComplete="off"
        onChange={(e) => { setCode(e.target.value); try { localStorage.setItem("irumon-admin", e.target.value); } catch {} }} />
      {survey && (
        <details className="panel" style={{ marginTop: 16 }}>
          <summary style={{ fontWeight: 700, cursor: "pointer" }}>アンケートの集計（{survey.responses}件）</summary>
          {SURVEY.map((q) => {
            const t = survey.totals[q.id] || {};
            const max = Math.max(1, ...Object.values(t));
            return (
              <div key={q.id} style={{ marginTop: 12 }}>
                <strong style={{ fontSize: 14 }}>{q.label}{q.when ? `（${q.when.in.map((v) => SURVEY.find((x) => x.id === q.when!.q)?.options.find((o) => o.id === v)?.label).join("・")}のみ）` : ""}</strong>
                {q.options.map((o) => (
                  <div key={o.id} className="sv-bar">
                    <span>{o.label}</span>
                    <i style={{ width: `${((t[o.id] || 0) / max) * 100}%` }} />
                    <span>{t[o.id] || 0}</span>
                  </div>
                ))}
              </div>
            );
          })}
          <p style={{ fontSize: 13, color: "#6b7472", marginTop: 16 }}>授業の終了後は、下のボタンで回答をすべて削除してください（元に戻せません）。</p>
          <button onClick={clearSurveyAll} style={{ color: "#c43d22", borderColor: "#e8b3a6" }}>
            {svArm ? "もう一度押すと すべて削除" : "アンケート回答をすべて削除"}
          </button>
        </details>
      )}
      <div className="seg" role="group" aria-label="表示" style={{ marginTop: 16, display: "inline-flex" }}>
        <button aria-pressed={tab === "pending"} onClick={() => setTab("pending")}>確認待ち</button>
        <button aria-pressed={tab === "approved"} onClick={() => setTab("approved")}>公開中</button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {items && items.length === 0 && <p className="hint">ありません。</p>}
      <div className="admin-list">
        {items?.map((e) => (
          <article key={e.id} className="panel admin-item">
            <div className="ex-pair">
              <img src={e.photoUrl} alt="元の写真" />
              <span className="ex-arrow" aria-hidden="true">→</span>
              <img src={e.toyUrl} alt="キャラ" />
            </div>
            <p className="nm" style={{ fontSize: 22, fontWeight: 900, margin: "10px 0 0" }}>{e.name}</p>
            <p className="hint" style={{ margin: "2px 0 6px" }}>
              もとは{e.object} ・ {e.finish} ・ {new Date(e.createdAt).toLocaleString("ja-JP")}
            </p>
            {(e.warnings?.length || e.blurred?.length || e.excluded?.length) ? (
              <div className="warn-tags">
                {e.warnings?.map((w) => <span key={"w" + w}>⚠ {label(w)}</span>)}
                {e.blurred?.map((w) => <span key={"b" + w} className="ok">モザイク済み：{label(w)}</span>)}
                {e.excluded?.map((w) => <span key={"x" + w} className="info">切り抜きで除外：{label(w)}</span>)}
              </div>
            ) : (
              <div className="warn-tags"><span className="ok">自動チェックで問題なし</span></div>
            )}
            <p style={{ margin: 0 }}>{e.personality}{e.catchphrase && `「${e.catchphrase}」`}</p>
            <div className="row">
              {tab === "pending" && (
                <button className="accent" disabled={busy === e.id} onClick={() => act(e.id, "approve")}>承認して公開</button>
              )}
              <button disabled={busy === e.id} onClick={() => act(e.id, "remove")}>
                {pendingRemove === e.id ? "もう一度押すと削除" : tab === "pending" ? "却下（削除）" : "非公開にして削除"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
