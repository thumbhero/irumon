"use client";

import { useCallback, useEffect, useState } from "react";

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
};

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
  function confirmRemove(id: string) {
    if (pendingRemove === id) return true;
    setPendingRemove(id);
    return false;
  }

  return (
    <main className="wrap" style={{ paddingTop: 24 }}>
      <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>いるモン 図鑑の管理</h1>
      <label className="hint" htmlFor="admin">管理コード（ADMIN_CODE）</label>
      <input id="admin" type="password" value={code} autoComplete="off"
        onChange={(e) => { setCode(e.target.value); try { localStorage.setItem("irumon-admin", e.target.value); } catch {} }} />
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
