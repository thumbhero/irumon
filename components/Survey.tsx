"use client";

import { useEffect, useState } from "react";
import { SURVEY, visible, type Answers } from "@/lib/survey";

const KEY = "irumon-survey", DEVICE = "irumon-device";

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE);
    if (!id) {
      id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(DEVICE, id);
    }
    return id;
  } catch { return ""; }
}

// Optional survey (parents, or adults playing on their own) on マイページ (about a minute). Answers are anonymous and only
// seen as totals by the owner.
export function Survey() {
  const [answers, setAnswers] = useState<Answers>({});
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (saved?.answers) { setAnswers(saved.answers); setDone(true); }
    } catch {}
  }, []);

  const toggle = (q: string, o: string, multi: boolean) =>
    setAnswers((a) => {
      const cur = a[q] || [];
      const next = multi ? (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]) : cur[0] === o ? [] : [o];
      return { ...a, [q]: next };
    });

  async function send() {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/survey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers: Object.fromEntries(SURVEY.filter((q) => visible(q, answers)).map((q) => [q.id, answers[q.id] || []])), device: deviceId() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "送信できませんでした");
      try { localStorage.setItem(KEY, JSON.stringify({ answers, at: new Date().toISOString() })); } catch {}
      setDone(true); setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const answered = SURVEY.filter((q) => visible(q, answers) && (answers[q.id] || []).length).length;

  return (
    <section className="card survey">
      <h2>かんたんアンケート <small>任意・1分</small></h2>
      {done && !open ? (
        <>
          <p className="ok-msg" style={{ marginTop: 0 }}>ご協力ありがとうございました！</p>
          <button className="linkish" onClick={() => setOpen(true)}>回答を変更する</button>
        </>
      ) : !open ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>大学の授業での事業検討の参考にさせてください。お名前などは聞きません。</p>
          <button className="accent" onClick={() => setOpen(true)}>こたえる</button>
        </>
      ) : (
        <>
          {SURVEY.filter((q) => visible(q, answers)).map((q) => (
            <fieldset key={q.id} className="sv-q">
              <legend>{q.label}</legend>
              <div className="sv-opts">
                {q.options.map((o) => {
                  const on = (answers[q.id] || []).includes(o.id);
                  return (
                    <button key={o.id} type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => toggle(q.id, o.id, q.multi)}>
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {error && <p className="err" role="alert">{error}</p>}
          <div className="row">
            <button className="accent" disabled={busy || answered === 0} onClick={send}>{busy ? "送信中…" : "送信する"}</button>
            <button onClick={() => setOpen(false)}>あとで</button>
          </div>
        </>
      )}
      <p className="sv-note">
        このアンケートは、早稲田大学ビジネススクールの授業「スタートアップ・ファクトリー」での事業検討のためだけに行っています。
        回答は匿名で、全体の集計として授業内でのみ使い、外部に提供することはありません。授業の終了後、すみやかに削除します。
      </p>
    </section>
  );
}
