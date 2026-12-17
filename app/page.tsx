"use client";

import { useEffect, useRef, useState } from "react";
import { FINISHES, type Analysis, type Finish } from "@/lib/prompts";

type Step = "analyze" | "generate" | null;

async function resize(file: File): Promise<{ dataUrl: string; b64: string }> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL("image/jpeg", 0.88);
  return { dataUrl, b64: dataUrl.split(",")[1] };
}

export default function Page() {
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<{ dataUrl: string; b64: string } | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>("figure");
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState("");
  const [canShare, setCanShare] = useState(false);
  const seq = useRef(0);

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

  async function generate(p = photo, a = analysis, f = finish, variation = false) {
    if (!p || !a) return;
    const my = ++seq.current;
    setStep("generate");
    setError("");
    try {
      const r = await call<{ image: string }>("/api/generate", {
        image: p.b64, mime: "image/jpeg", analysis: a, finish: f, variation,
      });
      if (my === seq.current) setResult(r.image);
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
      const data: ShareData = { title: analysis.name, text: `${analysis.name}「${analysis.catchphrase}」 #いるもん`, files: [file] };
      if (navigator.canShare && !navigator.canShare(data)) delete data.files;
      await navigator.share(data);
    } catch {}
  }

  const busyText = step === "analyze" ? "顔をさがしています" : step === "generate" ? "キャラクターを生成しています" : "";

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
          </section>
        </div>
      </main>
    </>
  );
}
