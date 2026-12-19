"use client";

import { useEffect, useRef, useState } from "react";
import { FINISHES, type Analysis, type Finish } from "@/lib/prompts";

type Step = "analyze" | "generate" | null;
type Photo = { dataUrl: string; b64: string };

// Characters made so far, shown before the visitor has made their own.
const EXAMPLES = [
  {
    name: "ジュウエンくん",
    object: "10円玉と強粘着ふせん",
    photo: "/examples/coins-photo.jpg",
    toy: "/examples/coins-plush.jpg",
    finish: "ぬいぐるみ",
  },
  {
    name: "バナナ箱のハコ太",
    object: "バナナの段ボール箱",
    photo: "/examples/banana-photo.jpg",
    toy: "/examples/banana-figure.jpg",
    finish: "フィギュア",
  },
];

const GOODS = [
  { id: "sticker", label: "ステッカー", note: "スマホやPCに。いちばん気軽な一枚" },
  { id: "acrylic", label: "アクリルスタンド", note: "見つけた場所に置いて、もう一度撮れる" },
  { id: "plush", label: "ぬいぐるみ", note: "世界に一体だけの、あなたの発見" },
  { id: "kit", label: "手づくりキット", note: "布とわたと型紙。自分の手で連れて帰る" },
  { id: "trade", label: "交換カード", note: "友だちと見せ合って、図鑑をうめよう" },
] as const;

async function resize(file: File): Promise<Photo> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL("image/jpeg", 0.88);
  return { dataUrl, b64: dataUrl.split(",")[1] };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

async function toJpegB64(src: string, max = 1024): Promise<string> {
  const img = await loadImage(src);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88).split(",")[1];
}

type GalleryItem = { id: string; name: string; object: string; finish: string; photoUrl: string; toyUrl: string };

function GoodsPreview({ id, img, name }: { id: string; img: string; name: string }) {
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

export default function Page() {
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>("figure");
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState("");
  const [wants, setWants] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<"idle" | "sending" | "done">("idle");
  const [canShare, setCanShare] = useState(false);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [galleryOn, setGalleryOn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [posted, setPosted] = useState<"idle" | "sending" | "done">("idle");
  const [postError, setPostError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    try { setCode(localStorage.getItem("irumon-code") || ""); } catch {}
    setCanShare(typeof navigator !== "undefined" && "share" in navigator);
    fetch("/api/gallery")
      .then((r) => r.json())
      .then((j) => { setGalleryOn(!!j.enabled); setGallery(Array.isArray(j.items) ? j.items : []); })
      .catch(() => {});
  }, []);

  async function call<T>(path: string, body: object): Promise<T> {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-access-code": code },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j.error || "エラーが発生しました") + (j.detail ? `\n（${j.detail}）` : ""));
    return j as T;
  }

  async function generate(p = photo, a = analysis, f = finish, variation = false) {
    if (!p || !a) return;
    const my = ++seq.current;
    setStep("generate");
    setError("");
    try {
      const r = await call<{ image: string }>("/api/generate", {
        image: p.b64, mime: "image/jpeg", analysis: a, finish: f, variation,
      });
      if (my === seq.current) { setResult(r.image); setPosted("idle"); setConsent(false); setPostError(""); }
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setStep(null);
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    setResult(null);
    setAnalysis(null);
    setSent("idle");
    let p;
    try { p = await resize(f); } catch { setError("この写真は読み込めませんでした"); return; }
    setPhoto(p);
    const my = ++seq.current;
    setStep("analyze");
    try {
      const r = await call<{ analysis: Analysis }>("/api/analyze", { image: p.b64, mime: "image/jpeg" });
      if (my !== seq.current) return;
      setAnalysis(r.analysis);
      await generate(p, r.analysis, finish, false);
    } catch (err) {
      if (my === seq.current) { setError((err as Error).message); setStep(null); }
    }
  }

  async function share() {
    if (!result || !analysis) return;
    try {
      const blob = await (await fetch(result)).blob();
      const file = new File([blob], `${analysis.name}.png`, { type: blob.type });
      const data: ShareData = { title: analysis.name, text: `${analysis.name}「${analysis.catchphrase}」 #いるモン`, files: [file] };
      if (navigator.canShare && !navigator.canShare(data)) delete data.files;
      await navigator.share(data);
    } catch {}
  }

  async function sendWants() {
    if (wants.length === 0) return;
    setSent("sending");
    try {
      await call("/api/interest", { options: wants, email, object: analysis?.object || "example" });
      setSent("done");
    } catch (e) {
      setSent("idle");
      setError((e as Error).message);
    }
  }

  async function postToGallery() {
    if (!photo || !result || !analysis || !consent) return;
    setPosted("sending");
    setPostError("");
    try {
      await call("/api/submit", {
        photo: photo.b64, toy: await toJpegB64(result), consent: true,
        name: analysis.name, object: analysis.object, personality: analysis.personality,
        catchphrase: analysis.catchphrase, finish: FINISHES[finish].label,
      });
      setPosted("done");
    } catch (e) {
      setPosted("idle");
      setPostError((e as Error).message);
    }
  }

  const busyText = step === "analyze" ? "顔をさがしています" : step === "generate" ? "キャラクターを生成しています" : "";
  const mine = !!(result && analysis);
  // Goods previews: the visitor's own character once made, otherwise the examples.
  const goodsImg = (i: number) => (mine ? result! : EXAMPLES[i % EXAMPLES.length].toy);
  const goodsName = (i: number) => (mine ? analysis!.name : EXAMPLES[i % EXAMPLES.length].name);

  return (
    <>
      <header>
        <div className="wrap">
          <h1 className="logo"><img src="/logo.png" alt="いるモン" width={1174} height={411} /></h1>
          <p>エレベーターのボタン、コンセント、照明、段ボール箱……。そこに「いる」顔を見つけて、フィギュアにします。</p>
          <label className="btn primary">
            <input className="file" type="file" accept="image/*" onChange={onFile} disabled={!!step} />
            写真を撮る・選ぶ
          </label>
        </div>
      </header>

      <main className="wrap">
        <div className="grid">
          <section className="panel">
            <h2>1. 元の写真</h2>
            {photo ? <img className="photo" src={photo.dataUrl} alt="アップロードした写真" /> : (
              <div className="empty">まだ写真がありません。<br />上のボタンから撮ってみよう。</div>
            )}
            <h2 style={{ marginTop: 20 }}>仕上げ</h2>
            <div className="seg" role="group" aria-label="仕上げ">
              {(Object.keys(FINISHES) as Finish[]).map((k) => (
                <button key={k} aria-pressed={finish === k} disabled={!!step}
                  onClick={() => { setFinish(k); if (analysis) generate(photo, analysis, k, false); }}>
                  {FINISHES[k].label}
                </button>
              ))}
            </div>
            <details style={{ marginTop: 20 }}>
              <summary className="hint">アクセスコード</summary>
              <input type="password" value={code} placeholder="管理者から聞いたコード" autoComplete="off"
                onChange={(e) => { setCode(e.target.value); try { localStorage.setItem("irumon-code", e.target.value); } catch {} }} />
            </details>
          </section>

          <section className="panel">
            <h2>2. 生まれたキャラ</h2>
            <div className="stage">
              {result ? <img src={result} alt={analysis ? `${analysis.name}のキャラクター画像` : "キャラクター画像"} /> : (
                <span className="hint">ここにキャラクターが現れます</span>
              )}
              {step && <div className="busy"><span className="dots">{busyText}</span></div>}
            </div>
            {error && <p className="err" role="alert" style={{ whiteSpace: "pre-line" }}>{error}</p>}
            <div className="row">
              <button className="accent" disabled={!analysis || !!step} onClick={() => generate(photo, analysis, finish, true)}>
                別のキャラにする
              </button>
              {result && <a className="btn" href={result} download={`${analysis?.name || "irumon"}.png`}>画像を保存</a>}
              {result && canShare && <button onClick={share}>シェア</button>}
            </div>
            {analysis && (
              <div className="bio">
                <p className="nm">{analysis.name}</p>
                <p className="obj">もとは{analysis.object}{!analysis.found && "（顔っぽさは控えめ）"}</p>
                <div>{analysis.personality}</div>
                {analysis.catchphrase && <div className="quote">「{analysis.catchphrase}」</div>}
              </div>
            )}
            {galleryOn && result && analysis && !step && (
              <div className="post">
                {posted === "done" ? (
                  <p className="post-done">図鑑に送りました！ 確認が終わると「これまでに生まれたいるモン」に載ります。</p>
                ) : (
                  <>
                    <label className="post-check">
                      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                      <span>みんなの図鑑に載せる（元の写真とキャラが公開されます。人の顔・名前・住所などが写っていないか確認してね）</span>
                    </label>
                    <button disabled={!consent || posted === "sending"} onClick={postToGallery}>
                      {posted === "sending" ? "送信中…" : "図鑑に送る"}
                    </button>
                    {postError && <p className="err" role="alert" style={{ whiteSpace: "pre-line" }}>{postError}</p>}
                  </>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="panel goods">
          <h2>3. {mine ? `${analysis!.name}を、` : "見つけたいるモンを、"}実物で連れて帰る？</h2>
          <p className="hint" style={{ marginTop: 0 }}>
            {mine
              ? "あなたのキャラでプレビューしています。ほしいものを選んでください（いくつでも）。"
              : "写真を撮ると、ここがあなたのキャラに変わります。いまは準備中で、人気のものから作ります。"}
          </p>
          <div className="goods-grid">
            {GOODS.map((g, i) => {
              const on = wants.includes(g.id);
              return (
                <button key={g.id} className="good" aria-pressed={on}
                  onClick={() => setWants((v) => (on ? v.filter((x) => x !== g.id) : [...v, g.id]))}>
                  <GoodsPreview id={g.id} img={goodsImg(i)} name={goodsName(i)} />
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
              <label className="hint" htmlFor="email" style={{ display: "block", marginTop: 16 }}>
                発売のお知らせを受け取る（任意）
              </label>
              <input id="email" type="text" inputMode="email" autoComplete="email" placeholder="メールアドレス"
                value={email} onChange={(e) => setEmail(e.target.value)} />
              <div className="row">
                <button className="accent" disabled={wants.length === 0 || sent === "sending"} onClick={sendWants}>
                  {sent === "sending" ? "送信中…" : wants.length ? `これがほしい！（${wants.length}）` : "ほしいものを選んでね"}
                </button>
              </div>
            </>
          )}
        </section>

        <section className="panel gallery">
          <h2>これまでに生まれたいるモン</h2>
          <div className="gallery-grid">
            {[
              ...gallery.map((g) => ({ key: g.id, name: g.name, object: g.object, finish: g.finish, photo: g.photoUrl, toy: g.toyUrl })),
              ...EXAMPLES.map((e) => ({ ...e, key: e.name })),
            ].map((ex) => (
              <figure key={ex.key} className="ex">
                <div className="ex-pair">
                  <img src={ex.photo} alt={`${ex.object}の写真`} loading="lazy" />
                  <span className="ex-arrow" aria-hidden="true">→</span>
                  <img src={ex.toy} alt={`${ex.name}（${ex.finish}）`} loading="lazy" />
                </div>
                <figcaption>
                  <strong>{ex.name}</strong>
                  <span>もとは{ex.object}{ex.finish ? ` ・ ${ex.finish}` : ""}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
