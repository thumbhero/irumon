"use client";

import { useEffect, useId, useState } from "react";
import { Scene } from "@/components/Scenes";

export const GOODS = [
  { id: "sticker", label: "ステッカー", note: "PCや水筒に貼って、毎日いっしょに" },
  { id: "acrylic", label: "アクリルスタンド", note: "机の上に。見つけた場所にも連れていける" },
  { id: "plush", label: "ぬいぐるみ", note: "ベッドやソファで、ぎゅっとできる" },
  { id: "kit", label: "手づくりキット", note: "親子で、布とわたから手づくり" },
  { id: "trade", label: "交換カード", note: "友だちと交換して、図鑑をうめよう" },
] as const;

// "Take it home as a real thing?" — product previews plus a demand survey.
export function GoodsSection({
  title, lead, img, cut, name, friend, onSend,
}: {
  title: string;
  lead: string;
  img: (i: number) => string;
  cut: (i: number) => string;
  name: (i: number) => string;
  friend: string;
  onSend: (options: string[], email: string) => Promise<void>;
}) {
  const [wants, setWants] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  // Example photos generated once by the owner; until then the illustrated scenes are shown.
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/api/scenes").then((r) => r.json()).then((j) => setPhotos(j.scenes || {})).catch(() => {});
  }, []);

  async function send() {
    if (wants.length === 0) return;
    setSent("sending");
    setError("");
    try {
      await onSend(wants, email);
      setSent("done");
    } catch (e) {
      setSent("idle");
      setError((e as Error).message);
    }
  }

  return (
    <section className="card goods">
      <h2>{title}</h2>
      <p className="hint" style={{ marginTop: 0 }}>{lead}</p>
      <div className="goods-grid">
        {GOODS.map((g, i) => {
          const on = wants.includes(g.id);
          return (
            <button key={g.id} className="good" aria-pressed={on}
              onClick={() => setWants((v) => (on ? v.filter((x) => x !== g.id) : [...v, g.id]))}>
              <div className="pv">
                {photos[g.id]
                  ? <img className="pv-photo" src={photos[g.id]} alt={`${g.label}の見本`} loading="lazy" />
                  : <Scene id={g.id} img={img(i)} cut={cut(i)} name={name(i)} friend={friend} uid={`${uid}${i}`} />}
              </div>
              <span className="good-label">{g.label}</span>
              <span className="good-note">{g.note}</span>
              <span className="good-want">{on ? "✓ ほしい" : "ほしい"}</span>
            </button>
          );
        })}
      </div>
      {sent === "done" ? (
        <p className="thanks">ありがとう！ 実物化の参考にします。{email && "準備ができたらお知らせします。"}</p>
      ) : (
        <>
          <label className="hint" htmlFor="email" style={{ display: "block", marginTop: 16 }}>発売のお知らせを受け取る（任意）</label>
          <input id="email" type="text" inputMode="email" autoComplete="email" placeholder="メールアドレス"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="err" role="alert">{error}</p>}
          <div className="row">
            <button className="accent" disabled={wants.length === 0 || sent === "sending"} onClick={send}>
              {sent === "sending" ? "送信中…" : wants.length ? `これがほしい！（${wants.length}）` : "ほしいものを選んでね"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
