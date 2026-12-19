"use client";

import { useState } from "react";

export const GOODS = [
  { id: "sticker", label: "ステッカー", note: "スマホやPCに。いちばん気軽な一枚" },
  { id: "acrylic", label: "アクリルスタンド", note: "見つけた場所に置いて、もう一度撮れる" },
  { id: "plush", label: "ぬいぐるみ", note: "世界に一体だけの、あなたの発見" },
  { id: "kit", label: "手づくりキット", note: "布とわたと型紙。自分の手で連れて帰る" },
  { id: "trade", label: "交換カード", note: "友だちと見せ合って、図鑑をうめよう" },
] as const;

export function GoodsPreview({ id, img, name }: { id: string; img: string; name: string }) {
  if (id === "sticker")
    return (
      <div className="pv pv-sticker">
        <div className="sticker"><img src={img} alt="" /></div>
      </div>
    );
  if (id === "acrylic")
    return (
      <div className="pv pv-acrylic">
        <div className="acrylic"><img src={img} alt="" /></div>
        <div className="acrylic-base" />
      </div>
    );
  if (id === "plush")
    return (
      <div className="pv pv-plush">
        <img src={img} alt="" />
        <span className="plush-tag">{name}</span>
      </div>
    );
  if (id === "kit")
    return (
      <div className="pv pv-kit">
        <div className="kit-box">
          <span className="kit-label">いるモン<br />手づくりキット</span>
          <img src={img} alt="" />
          <span className="kit-sub">型紙・布・わた入り</span>
        </div>
      </div>
    );
  return (
    <div className="pv pv-card">
      <div className="tcard">
        <span className="tcard-no">No.001</span>
        <img src={img} alt="" />
        <span className="tcard-name">{name}</span>
      </div>
    </div>
  );
}


// "Take it home as a real thing?" — product previews plus a demand survey.
export function GoodsSection({
  title, lead, img, name, onSend,
}: {
  title: string;
  lead: string;
  img: (i: number) => string;
  name: (i: number) => string;
  onSend: (options: string[], email: string) => Promise<void>;
}) {
  const [wants, setWants] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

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
              <GoodsPreview id={g.id} img={img(i)} name={name(i)} />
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
