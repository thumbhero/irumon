"use client";

import { useEffect, useRef, useState } from "react";
import { FINISHES, type Analysis, type Finish } from "@/lib/prompts";

type Step = "analyze" | "generate" | null;
type Photo = { dataUrl: string; b64: string; w: number; h: number };

const WANTS = [
  { id: "sticker", label: "ステッカー" },
  { id: "acrylic", label: "アクリルスタンド" },
  { id: "plush", label: "ぬいぐるみ" },
  { id: "kit", label: "手づくりキット" },
  { id: "trade", label: "友だちと交換したい" },
] as const;

async function resize(file: File): Promise<Photo> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL("image/jpeg", 0.88);
  return { dataUrl, b64: dataUrl.split(",")[1], w: c.width, h: c.height };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

// Shrink the generated toy before sending it back up (keeps requests well under host body limits).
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
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
}

function nextDexNo(): number {
  try {
    const n = Number(localStorage.getItem("irumon-dex") || 0) + 1;
    localStorage.setItem("irumon-dex", String(n));
    return n;
  } catch {
    return 1;
  }
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
};

// Draws the "discovery card": composite photo + badge + name/date strip.
async function drawCard(src: string, w: number, h: number, name: string, no: number, date: string) {
  const img = await loadImage(src);
  const W = 1080, H = Math.round((W * h) / w), strip = 150;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H + strip;
  const g = c.getContext("2d")!;
  const s = Math.max(W / img.width, H / img.height);
  g.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  try { await document.fonts.ready; } catch {}
  const font = '"Noto Sans JP", system-ui, sans-serif';
  const badge = `いるもん No.${String(no).padStart(3, "0")} 発見！`;
  g.font = `900 40px ${font}`;
  const bw = g.measureText(badge).width + 56;
  g.fillStyle = "#ffd23f";
  g.beginPath();
  g.roundRect(32, 32, bw, 72, 36);
  g.fill();
  g.fillStyle = "#1b1813";
  g.textBaseline = "middle";
  g.fillText(badge, 60, 69);
  g.fillStyle = "#1b1813";
  g.fillRect(0, H, W, strip);
  g.fillStyle = "#ffffff";
  g.font = `900 56px ${font}`;
  g.fillText(name, 40, H + strip / 2 - 6);
  g.fillStyle = "#ffd23f";
  g.font = `700 30px ${font}`;
  g.textAlign = "right";
  g.fillText(date, W - 40, H + strip / 2 - 22);
  g.fillStyle = "#b3aa98";
  g.font = `700 26px ${font}`;
  g.fillText("#いるもん", W - 40, H + strip / 2 + 22);
  return c.toDataURL("image/jpeg", 0.92);
}

export default function Page() {
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>("figure");
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState("");
  const [composite, setComposite] = useState<string | null>(null);
  const [compBusy, setCompBusy] = useState(false);
  const [compError, setCompError] = useState("");
  const [reveal, setReveal] = useState(70);
  const [dexNo, setDexNo] = useState(1);
  const [card, setCard] = useState<string | null>(null);
  const [wants, setWants] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<"idle" | "sending" | "done">("idle");
  const [canShare, setCanShare] = useState(false);
  const seq = useRef(0);
  const compSeq = useRef(0);
  const dexRef = useRef(1);

  useEffect(() => {
    try { setCode(localStorage.getItem("irumon-code") || ""); } catch {}
    setCanShare(typeof navigator !== "undefined" && "share" in navigator);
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

  async function makeComposite(p: Photo, a: Analysis, toy: string) {
    const my = ++compSeq.current;
    setCompBusy(true);
    setCompError("");
    setComposite(null);
    setCard(null);
    try {
      const toyB64 = await toJpegB64(toy);
      const r = await call<{ image: string }>("/api/composite", {
        image: p.b64, mime: "image/jpeg", toy: toyB64, toyMime: "image/jpeg",
        analysis: a, width: p.w, height: p.h,
      });
      if (my !== compSeq.current) return;
      setComposite(r.image);
      setReveal(70);
      setCard(await drawCard(r.image, p.w, p.h, a.name, dexRef.current, today()));
    } catch (e) {
      if (my === compSeq.current) setCompError((e as Error).message);
    } finally {
      if (my === compSeq.current) setCompBusy(false);
    }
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
      if (my !== seq.current) return;
      setResult(r.image);
      setStep(null);
      makeComposite(p, a, r.image);
    } catch (e) {
      if (my === seq.current) { setError((e as Error).message); setStep(null); }
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    setResult(null);
    setAnalysis(null);
    setComposite(null);
    setCard(null);
    setCompError("");
    setSent("idle");
    setWants([]);
    compSeq.current++;
    let p;
    try { p = await resize(f); } catch { setError("この写真は読み込めませんでした"); return; }
    setPhoto(p);
    const my = ++seq.current;
    setStep("analyze");
    try {
      const r = await call<{ analysis: Analysis }>("/api/analyze", { image: p.b64, mime: "image/jpeg" });
      if (my !== seq.current) return;
      setAnalysis(r.analysis);
      dexRef.current = nextDexNo();
      setDexNo(dexRef.current);
      await generate(p, r.analysis, finish, false);
    } catch (err) {
      if (my === seq.current) { setError((err as Error).message); setStep(null); }
    }
  }

  async function shareImage(src: string, filename: string) {
    if (!analysis) return;
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], filename, { type: blob.type });
      const data: ShareData = { title: analysis.name, text: `${analysis.name}「${analysis.catchphrase}」 #いるもん`, files: [file] };
      if (navigator.canShare && !navigator.canShare(data)) delete data.files;
      await navigator.share(data);
    } catch {}
  }

  async function sendWants() {
    if (wants.length === 0) return;
    setSent("sending");
    try {
      await call("/api/interest", { options: wants, email, object: analysis?.object });
      setSent("done");
    } catch (e) {
      setSent("idle");
      setError((e as Error).message);
    }
  }

  const busyText = step === "analyze" ? "顔をさがしています" : step === "generate" ? "キャラクターを生成しています" : "";
  const base = analysis?.name || "irumon";

  return (
    <>
      <header>
        <div className="wrap">
          <h1>いるもん</h1>
          <p>エレベーターのボタン、コンセント、照明、野菜の断面……。そこに「いる」顔を見つけて、フィギュアにします。</p>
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
              {result && <a className="btn" href={result} download={`${base}.png`}>画像を保存</a>}
              {result && canShare && <button onClick={() => shareImage(result, `${base}.png`)}>シェア</button>}
            </div>
            {analysis && (
              <div className="bio">
                <p className="nm">{analysis.name}</p>
                <p className="obj">もとは{analysis.object}{!analysis.found && "（顔っぽさは控えめ）"}</p>
                <div>{analysis.personality}</div>
                {analysis.catchphrase && <div className="quote">「{analysis.catchphrase}」</div>}
              </div>
            )}
          </section>
        </div>

        {photo && (result || compBusy) && (
          <section className="panel found">
            <h2>3. その場所に、いた。</h2>
            <p className="hint" style={{ marginTop: 0 }}>キャラを元の写真に置いてみました。スライダーを動かして見比べてね。</p>
            <div className="compare" style={{ aspectRatio: `${photo.w} / ${photo.h}` }}>
              <img src={photo.dataUrl} alt="元の写真" />
              {composite && (
                <img src={composite} alt={`${base}が写真の中にいる合成画像`}
                  style={{ clipPath: `inset(0 ${100 - reveal}% 0 0)` }} />
              )}
              {composite && <div className="divider" style={{ left: `${reveal}%` }} aria-hidden="true" />}
              {composite && <span className="badge">いるもん No.{String(dexNo).padStart(3, "0")} 発見！</span>}
              {compBusy && <div className="busy"><span className="dots">写真に置いています</span></div>}
            </div>
            {composite && (
              <>
                <input className="slider" type="range" min={0} max={100} value={reveal}
                  aria-label="合成前後を比べるスライダー" onChange={(e) => setReveal(Number(e.target.value))} />
                <div className="slider-labels"><span>いた！</span><span>いつもの景色</span></div>
              </>
            )}
            {compError && <p className="err" role="alert" style={{ whiteSpace: "pre-line" }}>{compError}</p>}
            <div className="row">
              {card && <a className="btn accent" href={card} download={`${base}_発見カード.jpg`}>発見カードを保存</a>}
              {card && canShare && <button onClick={() => shareImage(card, `${base}_card.jpg`)}>シェア</button>}
              {result && analysis && (
                <button disabled={compBusy} onClick={() => makeComposite(photo, analysis, result)}>置き直す</button>
              )}
            </div>
          </section>
        )}

        {analysis && result && (
          <section className="panel want">
            <h2>4. {analysis.name}を、実物で連れて帰る？</h2>
            {sent === "done" ? (
              <p className="thanks">ありがとう！ 実物化の参考にします。{email && "準備ができたらお知らせします。"}</p>
            ) : (
              <>
                <p className="hint" style={{ marginTop: 0 }}>ほしいものを選んでください（いくつでも）。いまは準備中で、人気のものから作ります。</p>
                <div className="chips">
                  {WANTS.map((w) => (
                    <button key={w.id} aria-pressed={wants.includes(w.id)}
                      onClick={() => setWants((v) => (v.includes(w.id) ? v.filter((x) => x !== w.id) : [...v, w.id]))}>
                      {w.label}
                    </button>
                  ))}
                </div>
                <label className="hint" htmlFor="email" style={{ display: "block", marginTop: 14 }}>
                  発売のお知らせを受け取る（任意）
                </label>
                <input id="email" type="text" inputMode="email" autoComplete="email" placeholder="メールアドレス"
                  value={email} onChange={(e) => setEmail(e.target.value)} />
                <div className="row">
                  <button className="accent" disabled={wants.length === 0 || sent === "sending"} onClick={sendWants}>
                    {sent === "sending" ? "送信中…" : "これがほしい！"}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}
