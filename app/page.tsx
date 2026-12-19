"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BLOCKING_RISKS, DEFAULT_FINISH, FINISHES, RISK_LABELS, type Analysis, type Finish } from "@/lib/prompts";
import { captureVideo, cropForGallery, maskLogos, resize, thumb, toJpegB64, type GalleryCrop, type Photo } from "@/lib/client";
import { GoodsSection } from "@/components/Goods";
import { CardModal } from "@/components/CardModal";
import { Scanner } from "@/components/Scanner";
import { Battle, type Fighter } from "@/components/Battle";
import { Survey } from "@/components/Survey";
import { addFriend, fetchCard, readFriends, removeFriend, writeFriends, type Card, type Friend } from "@/lib/cards";
import { mergeFriends, mergeMine } from "@/lib/sync";
import { VERSION } from "@/lib/version";
import { levelOf } from "@/lib/level";
import { CameraIcon, FlipIcon, ImageIcon, PinIcon, UserIcon } from "@/components/Icons";

type Tab = "find" | "found" | "me";
type Step = "analyze" | "generate" | null;
type Cam = "off" | "starting" | "on" | "denied" | "unsupported";
type GalleryItem = { id: string; name: string; object: string; finish: string; photoUrl: string; toyUrl: string };
type Mine = { id: string; name: string; object: string; toy: string; at: string; catchphrase?: string; finish?: string; card?: Card; xp?: number };

// Characters made so far, shown until the gallery has entries of its own.
const EXAMPLES = [
  { name: "ジュウエンくん", object: "10円玉と強粘着ふせん", photo: "/examples/coins-photo.jpg", toy: "/examples/coins-plush.jpg", cut: "/examples/coins-plush-cut.png", finish: "ぬいぐるみ" },
  { name: "バナナ箱のハコ太", object: "バナナの段ボール箱", photo: "/examples/banana-photo.jpg", toy: "/examples/banana-figure.jpg", cut: "/examples/banana-figure-cut.png", finish: "フィギュア" },
];

const TABS: { id: Tab; label: string; Icon: typeof CameraIcon }[] = [
  { id: "find", label: "さがす", Icon: CameraIcon },
  { id: "found", label: "みつけた", Icon: PinIcon },
  { id: "me", label: "マイページ", Icon: UserIcon },
];

const store = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
  },
  set(k: string, v: unknown) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
  },
};

export default function Page() {
  const [tab, setTab] = useState<Tab>("find");
  const [code, setCode] = useState("");
  const [cam, setCam] = useState<Cam>("off");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish>(DEFAULT_FINISH);
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState("");
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [galleryOn, setGalleryOn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [posted, setPosted] = useState<"idle" | "sending" | "done">("idle");
  const [postError, setPostError] = useState("");
  const [crop, setCrop] = useState<GalleryCrop | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  const [canShare, setCanShare] = useState(false);
  const [clearArm, setClearArm] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [cardView, setCardView] = useState<{ card: Card; toySrc: string } | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);
  const [cardError, setCardError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState("");
  const mineIdRef = useRef<string | null>(null);
  const [battle, setBattle] = useState<{ you: Fighter; them: Fighter; mineId: string; xp: number } | null>(null);
  const [picking, setPicking] = useState<Friend | null>(null);
  // account (parent signs in with LINE)
  const [account, setAccount] = useState<{ loginAvailable: boolean; user: { limit: number; usedToday: number } | null } | null>(null);
  const [sync, setSync] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [loginNote, setLoginNote] = useState("");
  const [delArm, setDelArm] = useState(false);
  const syncReady = useRef(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  // ---------- boot ----------
  useEffect(() => {
    setCode(store.get("irumon-code-v2", "") || (() => { try { return localStorage.getItem("irumon-code") || ""; } catch { return ""; } })());
    setMine(store.get<Mine[]>("irumon-mine", []));
    setFriends(readFriends());
    setCanShare(typeof navigator !== "undefined" && "share" in navigator);
    const fromHash = () => {
      const h = location.hash.slice(1);
      setTab(h === "found" || h === "me" ? h : "find");
    };
    fromHash();
    addEventListener("hashchange", fromHash);
    const q = new URLSearchParams(location.search).get("login");
    if (q) {
      setLoginNote({ ok: "ログインしました。キャラとレベルは このアカウントに保存されます。", cancel: "ログインをキャンセルしました", error: "ログインできませんでした。もう一度ためしてください", unavailable: "ログインは準備中です" }[q] || "");
      history.replaceState(null, "", location.pathname + location.hash);
    }
    loadAccount();
    fetch("/api/gallery")
      .then((r) => r.json())
      .then((j) => { setGalleryOn(!!j.enabled); setGallery(Array.isArray(j.items) ? j.items : []); })
      .catch(() => {});
    return () => removeEventListener("hashchange", fromHash);
  }, []);

  function go(t: Tab) {
    setTab(t);
    history.replaceState(null, "", t === "find" ? location.pathname : `#${t}`);
    scrollTo({ top: 0 });
  }

  // ---------- camera ----------
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCam((c) => (c === "on" || c === "starting" ? "off" : c));
  }, []);

  const startCamera = useCallback(async (face: "environment" | "user") => {
    if (!navigator.mediaDevices?.getUserMedia) { setCam("unsupported"); return; }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setCam("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
      setCam("on");
    } catch {
      setCam("denied");
    }
  }, []);

  // The camera only opens when the visitor asks for it; it closes when they leave the tab or the app.
  useEffect(() => {
    if (tab !== "find") stopCamera();
  }, [tab, stopCamera]);

  useEffect(() => {
    const onHide = () => { if (document.hidden) stopCamera(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [stopCamera]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  // keep the <video> attached when it re-mounts
  useEffect(() => {
    if (cam === "on" && videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  });

  // ---------- API ----------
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

  function remember(a: Analysis, img: string) {
    const id = crypto.randomUUID();
    mineIdRef.current = id;
    thumb(img).then((t) => {
      const entry: Mine = { id, name: a.name, object: a.object, catchphrase: a.catchphrase, finish: FINISHES[finish]?.label, toy: t, at: new Date().toISOString() };
      setMine((v) => {
        let next = [entry, ...v].slice(0, 60);
        while (next.length && !store.set("irumon-mine", next)) next = next.slice(0, -1); // storage full: drop oldest
        return next;
      });
    }).catch(() => {});
  }

  async function generate(p = photo, a = analysis, f = finish, variation = false) {
    if (!p || !a) return;
    const my = ++seq.current;
    setStep("generate");
    setError("");
    try {
      const ref = await maskLogos(p, a).catch(() => p); // logos / car emblems hidden before generation
      const r = await call<{ image: string }>("/api/generate", { image: ref.b64, mime: "image/jpeg", analysis: a, finish: f, variation });
      setAccount((x) => (x?.user ? { ...x, user: { ...x.user, usedToday: x.user.usedToday + 1 } } : x));
      if (my !== seq.current) return;
      setResult(r.image);
      setPosted("idle");
      setConsent(false);
      setPostError("");
      remember(a, r.image);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setStep(null);
    }
  }

  async function process(p: Photo) {
    stopCamera();
    setPhoto(p);
    setAnalysis(null);
    setResult(null);
    setError("");
    const my = ++seq.current;
    setStep("analyze");
    try {
      const r = await call<{ analysis: Analysis }>("/api/analyze", { image: p.b64, mime: "image/jpeg" });
      if (my !== seq.current) return;
      setAnalysis(r.analysis);
      await generate(p, r.analysis, finish, false);
    } catch (e) {
      if (my === seq.current) { setError((e as Error).message); setStep(null); }
    }
  }

  const needLogin = !!account?.loginAvailable && !account.user;

  function shutter() {
    if (step) return;
    if (needLogin) { setError("キャラをつくるには、保護者の方の LINEログインが必要です"); return; }
    if (photo) { // start over
      seq.current++;
      setPhoto(null); setAnalysis(null); setResult(null); setError("");
      startCamera(facing);
      return;
    }
    if (cam === "on" && videoRef.current?.videoWidth) {
      process(captureVideo(videoRef.current, facing === "user"));
      return;
    }
    if (cam === "denied" || cam === "unsupported") fileRef.current?.click();
    else startCamera(facing);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { process(await resize(f)); } catch { setError("この写真は読み込めませんでした"); }
  }

  function flip() {
    const next = facing === "environment" ? "user" : "environment";
    setFacing(next);
    if (!photo) startCamera(next);
  }

  // ---------- gallery submission ----------
  useEffect(() => {
    setCrop(null);
    if (photo && analysis && result) cropForGallery(photo, analysis).then(setCrop).catch(() => setCrop(null));
  }, [photo, analysis, result]);

  const blocked = !!crop?.inside.some((r) => BLOCKING_RISKS.includes(r.type));
  const warnings = crop?.warnings || [];

  async function postToGallery() {
    if (!photo || !result || !analysis || !consent || !crop || blocked) return;
    setPosted("sending");
    setPostError("");
    try {
      await call("/api/submit", {
        photo: crop.dataUrl.split(",")[1], toy: await toJpegB64(result), consent: true,
        risks: crop.inside, blurred: crop.blurred, excluded: crop.excluded,
        name: analysis.name, object: analysis.object, personality: analysis.personality,
        catchphrase: analysis.catchphrase, finish: FINISHES[finish].label,
      });
      setPosted("done");
    } catch (e) {
      setPosted("idle");
      setPostError((e as Error).message);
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

  // ---------- account & sync ----------
  async function loadAccount() {
    try {
      const j = await (await fetch("/api/me", { cache: "no-store" })).json();
      setAccount({ loginAvailable: !!j.loginAvailable, user: j.user });
      if (!j.user) return;
      // First sync on this phone: combine what's here with what the account already has.
      const m = mergeMine(store.get<Mine[]>("irumon-mine", []), (j.data?.mine || []) as Mine[]);
      const f = mergeFriends(readFriends(), (j.data?.friends || []) as Friend[]);
      setMine(m); store.set("irumon-mine", m);
      setFriends(f); writeFriends(f);
      syncReady.current = true;
      await pushSync(m, f);
    } catch {
      setAccount((a) => a || { loginAvailable: false, user: null });
    }
  }

  async function pushSync(m: Mine[], f: Friend[]) {
    setSync("saving");
    try {
      const r = await fetch("/api/me", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ mine: m, friends: f }) });
      if (!r.ok) throw new Error();
      const j = await r.json();
      // Thumbnails come back as uploaded URLs; keep the local copy in step (but keep newer local changes).
      const cur = store.get<Mine[]>("irumon-mine", []);
      const up = new Map((j.mine as Mine[]).map((x) => [x.id, x.toy]));
      const next = cur.map((x) => (x.toy.startsWith("data:") && up.get(x.id) ? { ...x, toy: up.get(x.id)! } : x));
      store.set("irumon-mine", next);
      setSync("saved");
    } catch {
      setSync("error");
    }
  }

  // Save to the account shortly after anything changes.
  useEffect(() => {
    if (!syncReady.current || !account?.user) return;
    const t = setTimeout(() => pushSync(store.get<Mine[]>("irumon-mine", []), readFriends()), 1500);
    return () => clearTimeout(t);
  }, [mine, friends]); // eslint-disable-line react-hooks/exhaustive-deps

  // Home Screen app: LINE login happens in a separate browser sheet that doesn't share
  // cookies with the app, so the app claims the finished login by its own random id.
  function startLogin(e: React.MouseEvent) {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return; // normal browser: follow the link
    e.preventDefault();
    const rid = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    store.set("irumon-rid", { rid, at: Date.now() });
    location.href = `/api/auth/line?rid=${rid}`;
  }

  const claiming = useRef(false);
  const claim = useCallback(async () => {
    const p = store.get<{ rid: string; at: number } | null>("irumon-rid", null);
    if (!p || claiming.current) return;
    if (Date.now() - p.at > 5 * 60e3) { store.set("irumon-rid", null); return; }
    claiming.current = true;
    try {
      const j = await (await fetch("/api/auth/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rid: p.rid }) })).json();
      if (j.ok) {
        store.set("irumon-rid", null);
        setLoginNote("ログインしました。キャラとレベルは このアカウントに保存されます。");
        await loadAccount();
      }
    } catch {} finally { claiming.current = false; }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    claim();
    const onVis = () => { if (document.visibilityState === "visible") claim(); };
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(() => { if (store.get("irumon-rid", null)) claim(); }, 2500);
    return () => { document.removeEventListener("visibilitychange", onVis); clearInterval(t); };
  }, [claim]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    syncReady.current = false;
    setAccount((a) => (a ? { ...a, user: null } : a));
    setSync("idle");
    setLoginNote("ログアウトしました。このスマホのデータは そのまま残っています。");
  }

  async function deleteAccount() {
    if (!delArm) { setDelArm(true); return; }
    setDelArm(false);
    const r = await fetch("/api/me", { method: "DELETE" }).catch(() => null);
    if (!r || !r.ok) { setLoginNote("削除できませんでした。もう一度ためしてください"); return; }
    syncReady.current = false;
    setAccount((a) => (a ? { ...a, user: null } : a));
    setLoginNote("アカウントと保存データを削除しました。");
  }

  // ---------- cards (QR) ----------
  function saveMine(next: Mine[]) {
    setMine(next);
    store.set("irumon-mine", next);
  }

  async function openCard(src: string, info: { name: string; object: string; catchphrase?: string; finish?: string }, mineId: string | null) {
    setCardError("");
    const existing = mineId ? mine.find((m) => m.id === mineId)?.card : undefined;
    if (existing) { setCardView({ card: existing, toySrc: src }); return; }
    setCardBusy(mineId || "result");
    try {
      const { card } = await call<{ card: Card }>("/api/card", {
        toy: await toJpegB64(src, 640),
        name: info.name, object: info.object, catchphrase: info.catchphrase || "", finish: info.finish || "",
      });
      if (mineId) saveMine(mine.map((m) => (m.id === mineId ? { ...m, card } : m)));
      setCardView({ card, toySrc: src });
    } catch (e) {
      setCardError((e as Error).message);
    } finally {
      setCardBusy(null);
    }
  }

  const onScan = useCallback(async (id: string) => {
    setScanning(false);
    setScanNote("よみこみ中…");
    try {
      if (store.get<Mine[]>("irumon-mine", []).some((m) => m.card?.id === id)) { setScanNote("これは自分のカードだよ"); return; }
      const card = await fetchCard(id);
      const r = addFriend(card);
      setFriends(readFriends());
      setScanNote(r === "added" ? `${card.name}が なかまになった！` : `${card.name}は もう図鑑にいるよ`);
    } catch (e) {
      setScanNote((e as Error).message);
    }
  }, []);

  function startBattle(f: Friend, m?: Mine) {
    const pick = m || (mine.length === 1 ? mine[0] : undefined);
    if (!pick) { setPicking(f); return; }
    setPicking(null);
    const lv = levelOf(pick.xp);
    // The computer-controlled friend fights at your level, so every match stays close.
    setBattle({
      you: { name: pick.name, img: pick.toy, seed: pick.id, lv },
      them: { name: f.name, img: f.toyUrl, seed: f.id, lv },
      mineId: pick.id, xp: pick.xp || 0,
    });
  }

  function addXp(mineId: string, gain: number) {
    const list = store.get<Mine[]>("irumon-mine", []);
    saveMine(list.map((x) => (x.id === mineId ? { ...x, xp: (x.xp || 0) + gain } : x)));
    const xp = (list.find((x) => x.id === mineId)?.xp || 0) + gain;
    const lv = levelOf(xp);
    setBattle((b) => (b && b.mineId === mineId ? { ...b, you: { ...b.you, lv }, them: { ...b.them, lv } } : b));
  }

  const sendWants = (options: string[], email: string) =>
    call("/api/interest", { options, email, object: analysis?.object || "example" }).then(() => undefined);

  const saveCode = (v: string) => { setCode(v); store.set("irumon-code-v2", v); };
  const needsCode = /アクセスコード/.test(error);
  const isMine = !!(result && analysis);
  const galleryList = [
    ...gallery.map((g) => ({ key: g.id, name: g.name, object: g.object, finish: g.finish, photo: g.photoUrl, toy: g.toyUrl })),
    ...EXAMPLES.map((e) => ({ ...e, key: e.name })),
  ];

  // ---------- views ----------
  const viewfinder = (
    <div className="vf">
      {photo ? (
        <img className="vf-media" src={photo.dataUrl} alt="撮った写真" />
      ) : (
        <video ref={videoRef} className="vf-media" playsInline muted autoPlay
          style={{ display: cam === "on" ? "block" : "none", transform: facing === "user" ? "scaleX(-1)" : undefined }} />
      )}
      {!photo && cam !== "on" && (
        <div className="vf-empty">
          {cam === "starting" ? (
            <p>カメラを準備しています…</p>
          ) : cam === "denied" || cam === "unsupported" ? (
            <p>カメラが使えないみたい。<br />左下のボタンからアルバムの写真を選んでね。</p>
          ) : needLogin ? (
            <div className="vf-login">
              <p>身のまわりに隠れている<br />「顔」をさがそう！</p>
              <a className="btn line-btn" href="/api/auth/line" onClick={startLogin}>LINEでログイン</a>
              <small>保護者の方がログインすると<br />キャラを つくれるよ</small>
            </div>
          ) : (
            <p>身のまわりに隠れている<br />「顔」をさがそう！<br /><span className="vf-hint">下のボタンでカメラをひらこう</span></p>
          )}
        </div>
      )}
      {!photo && cam === "on" && (
        <button className="vf-close" aria-label="カメラを閉じる" onClick={stopCamera}>×</button>
      )}
      <div className={`corners${step === "analyze" ? " scanning" : ""}`} aria-hidden="true"><i /><i /><i /><i /></div>
      {step === "analyze" && <div className="scanline" aria-hidden="true" />}
      {step === "analyze" && <div className="vf-pill">さがしています…</div>}
      {analysis && (step === "generate" || result) && (
        <div className="vf-pill found" role="status">
          <img src="/logo.png" alt="いるモン" />
          <span>{analysis.found ? "を みつけた！" : "…かも？"}</span>
        </div>
      )}
      {step === "generate" && <div className="vf-sub">キャラにしています…</div>}
    </div>
  );

  const controls = (
    <div className="controls">
      <button className="round" aria-label="アルバムから選ぶ" onClick={() => (needLogin ? setError("キャラをつくるには、保護者の方の LINEログインが必要です") : fileRef.current?.click())} disabled={!!step}><ImageIcon /></button>
      <button className={`shutter${!photo && cam !== "on" && !step && !needLogin ? " invite" : ""}`}
        aria-label={photo ? "もう一度さがす" : cam === "on" ? "撮影する" : cam === "denied" || cam === "unsupported" ? "アルバムから選ぶ" : "カメラをひらく"}
        onClick={shutter} disabled={!!step || cam === "starting"}>
        <span>{photo && !step ? <FlipIcon size={30} /> : <CameraIcon size={34} />}</span>
      </button>
      <button className="round" aria-label="カメラを切り替える" onClick={flip} disabled={!!step || !!photo}><FlipIcon /></button>
      <input ref={fileRef} className="file" type="file" accept="image/*" onChange={onFile} />
    </div>
  );

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="logo"><img src="/logo.png" alt="いるモン" width={1174} height={411} /></h1>
        <nav className="tabs" aria-label="メニュー">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
              <Icon /> {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="app-main">
        {tab === "find" && (
          <>
            {viewfinder}
            {controls}
            {photo && !step && <p className="hint center">まんなかのボタンで、もう一度さがせます</p>}
            {error && (
              <div className="card">
                <p className="err" role="alert" style={{ whiteSpace: "pre-line", marginTop: 0 }}>{error}</p>
                {needsCode && (
                  <>
                    <label className="hint" htmlFor="code1">アクセスコード</label>
                    <input id="code1" type="password" value={code} autoComplete="off" onChange={(e) => saveCode(e.target.value)} />
                    <div className="row"><button className="accent" onClick={() => photo && process(photo)}>もう一度ためす</button></div>
                  </>
                )}
              </div>
            )}

            {isMine && (
              <section className="card result" ref={resultRef}>
                <div className="result-img"><img src={result!} alt={`${analysis!.name}のキャラクター画像`} /></div>
                <p className="nm">{analysis!.name}</p>
                <p className="obj">もとは{analysis!.object}{!analysis!.found && "（顔っぽさは控えめ）"}</p>
                <div>{analysis!.personality}</div>
                {analysis!.catchphrase && <div className="quote">「{analysis!.catchphrase}」</div>}

                <p className="label">仕上げ</p>
                <div className="chips" role="group" aria-label="仕上げ">
                  {(Object.keys(FINISHES) as Finish[]).map((k) => (
                    <button key={k} aria-pressed={finish === k} disabled={!!step}
                      onClick={() => { setFinish(k); generate(photo, analysis, k, false); }}>{FINISHES[k].label}</button>
                  ))}
                </div>
                <div className="row">
                  <button className="accent" disabled={!!step} onClick={() => generate(photo, analysis, finish, true)}>別のキャラにする</button>
                  <a className="btn" href={result!} download={`${analysis!.name}.png`}>保存</a>
                  {canShare && <button onClick={share}>シェア</button>}
                  <button disabled={!!step || cardBusy !== null}
                    onClick={() => openCard(result!, { name: analysis!.name, object: analysis!.object, catchphrase: analysis!.catchphrase, finish: FINISHES[finish]?.label }, mineIdRef.current)}>
                    {cardBusy === "result" ? "カードを作成中…" : "QRカードにする"}
                  </button>
                </div>
                {cardError && tab === "find" && <p className="err" role="alert">{cardError}</p>}

                {galleryOn && !step && (
                  <div className="post">
                    {posted === "done" ? (
                      <p className="post-done">図鑑に送りました！ 確認が終わると「みつけた」に載ります。</p>
                    ) : blocked ? (
                      <p className="post-block">この写真には人の顔や子どもが写っているため、図鑑には載せられません。キャラの保存やシェアはできます。</p>
                    ) : (
                      <>
                        <p className="post-title">みんなの図鑑に載せる</p>
                        <div className="post-preview">
                          {crop ? <img src={crop.dataUrl} alt="図鑑に公開される写真（切り抜き）" /> : <span className="hint">準備中…</span>}
                          <img src={result!} alt="" />
                        </div>
                        <p className="hint" style={{ margin: 0 }}>
                          公開されるのは顔のまわりの切り抜きとキャラだけです。位置情報などのデータは送りません。
                          {crop && crop.blurred.length > 0 && ` ${crop.blurred.map((t) => RISK_LABELS[t]).join("・")}にモザイクをかけました。`}
                        </p>
                        {warnings.length > 0 && (
                          <p className="post-warn">⚠ 切り抜きに {warnings.map((w) => RISK_LABELS[w]).join("・")} が写っているかもしれません。確認してから送ってね。</p>
                        )}
                        <label className="post-check">
                          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                          <span>上の2枚を公開してOK。人の顔・名前・住所などが写っていないことを確認しました</span>
                        </label>
                        <button disabled={!consent || !crop || posted === "sending"} onClick={postToGallery}>
                          {posted === "sending" ? "送信中…" : "図鑑に送る"}
                        </button>
                        {postError && <p className="err" role="alert" style={{ whiteSpace: "pre-line" }}>{postError}</p>}
                      </>
                    )}
                  </div>
                )}
              </section>
            )}

            <GoodsSection
              title={isMine ? `${analysis!.name}を、実物で連れて帰る？` : "見つけたいるモンを、実物で連れて帰る？"}
              lead={isMine ? "こんなふうに、暮らしの中へ（写真は見本です）。ほしいものを選んでください（いくつでも）。" : "こんなふうに、暮らしの中へ（写真は見本です）。いまは準備中で、人気のものから作ります。"}
              img={(i) => EXAMPLES[i % EXAMPLES.length].toy}
              cut={(i) => EXAMPLES[i % EXAMPLES.length].cut}
              name={(i) => EXAMPLES[i % EXAMPLES.length].name}
              friend={EXAMPLES[1].toy}
              onSend={sendWants}
            />
          </>
        )}

        {tab === "found" && (
          <section className="card gallery">
            <h2>みんなの いるモン図鑑</h2>
            <p className="hint" style={{ marginTop: 0 }}>これまでに見つかった いるモン たち。{galleryList.length}体</p>
            <div className="gallery-grid">
              {galleryList.map((ex) => (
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
            <div className="row"><button className="accent" onClick={() => go("find")}><CameraIcon /> さがしに行く</button></div>
          </section>
        )}

        {tab === "me" && (
          <>
            <section className="card account">
              {account?.user ? (
                <>
                  <h2><span className="line-dot" aria-hidden="true" /> ログイン中</h2>
                  <p className="hint" style={{ marginTop: 0 }}>
                    キャラ・レベル・ともだちは アカウントに保存されます（{sync === "saving" ? "保存中…" : sync === "error" ? "保存に失敗しました。あとで もう一度保存します" : "保存ずみ"}）。
                    きょう つくれる のこり：<b>{Math.max(0, account.user.limit - account.user.usedToday)} 体</b>
                  </p>
                  <div className="row" style={{ marginTop: 0 }}>
                    <button onClick={logout}>ログアウト</button>
                    <button className="danger" onClick={deleteAccount}>{delArm ? "もう一度押すと すべて削除" : "アカウントを削除"}</button>
                  </div>
                </>
              ) : account?.loginAvailable ? (
                <>
                  <h2>保護者の方へ</h2>
                  <p className="hint" style={{ marginTop: 0 }}>キャラをつくるには、保護者の方の LINEログインが必要です。キャラとレベルは ほかのスマホでも使えます。LINEからは 名前やメールは 受け取りません。</p>
                  <a className="btn line-btn" href="/api/auth/line" onClick={startLogin}>LINEでログイン（保護者）</a>
                  <p className="hint"><a href="/privacy">プライバシーについて</a></p>
                </>
              ) : null}
              {loginNote && <p className="ok-msg" role="status">{loginNote}</p>}
            </section>
            <section className="card">
              <h2>わたしの いるモン</h2>
              {mine.length === 0 ? (
                <p className="hint">まだいません。「さがす」で最初の1体を見つけよう！</p>
              ) : (
                <>
                  <p className="hint" style={{ marginTop: 0 }}>このスマホに保存されています。{mine.length}体。タップするとQRカードになります。</p>
                  <div className="mine-grid">
                    {mine.map((m) => (
                      <button key={m.id} className="mine" disabled={cardBusy !== null} onClick={() => openCard(m.toy, m, m.id)}>
                        <img src={m.toy} alt={m.name} loading="lazy" />
                        <span className="mine-lv">Lv.{levelOf(m.xp)}</span>
                        <span className="mine-cap"><strong>{m.name}</strong><span>{cardBusy === m.id ? "カード作成中…" : new Date(m.at).toLocaleDateString("ja-JP")}</span></span>
                      </button>
                    ))}
                  </div>
                  {cardError && <p className="err" role="alert">{cardError}</p>}
                  <div className="row">
                    <button onClick={() => {
                      if (!clearArm) { setClearArm(true); return; }
                      setMine([]); store.set("irumon-mine", []); setClearArm(false);
                    }}>{clearArm ? "もう一度押すとすべて消えます" : "このスマホから消す"}</button>
                  </div>
                </>
              )}
            </section>
            <section className="card">
              <h2>ともだちの いるモン</h2>
              <p className="hint" style={{ marginTop: 0 }}>ともだちのQRカードを読みこむと、ここに なかまが増えます。なかまとは「たいせん」で あそべるよ。</p>
              <div className="row" style={{ marginTop: 0 }}>
                <button className="accent" onClick={() => { setScanNote(""); setScanning(true); }}><CameraIcon /> QRを読む</button>
              </div>
              {scanNote && <p className="ok-msg" role="status">{scanNote}</p>}
              {friends.length > 0 && mine.length === 0 && <p className="hint">たいせんするには、まず自分の いるモンを 見つけよう。</p>}
              {friends.length > 0 && (
                <div className="mine-grid" style={{ marginTop: 12 }}>
                  {friends.map((f) => (
                    <figure key={f.id} className="mine friend">
                      <img src={f.toyUrl} alt={f.name} loading="lazy" />
                      <figcaption className="mine-cap"><strong>{f.name}</strong><span>{f.object}</span></figcaption>
                      <div className="friend-acts">
                        <button className="accent" disabled={mine.length === 0} onClick={() => startBattle(f)}>たいせん</button>
                      </div>
                      <button className="friend-x" aria-label={`${f.name}を図鑑から外す`} onClick={() => setFriends(removeFriend(f.id))}>×</button>
                    </figure>
                  ))}
                </div>
              )}
            </section>
            <Survey />
            <section className="card">
              <h2>せってい</h2>
              {account?.loginAvailable ? (
                <p className="hint">{account.user ? "ログイン中です。" : "キャラをつくるには、上の「LINEでログイン」から保護者の方がログインしてください。"}</p>
              ) : (
                <>
                  <label className="hint" htmlFor="code2">アクセスコード</label>
                  <input id="code2" type="password" value={code} placeholder="教えてもらったコード" autoComplete="off" onChange={(e) => saveCode(e.target.value)} />
                </>
              )}
              <p className="hint">バージョン {VERSION}</p>
              <p className="hint">『いるモン』は、身のまわりに隠れている顔を見つけて、生成AIでオリジナルキャラクターにするあそびです。</p>
            </section>
          </>
        )}
      </main>
      <div className="wave" aria-hidden="true">
        <svg viewBox="0 0 400 90" preserveAspectRatio="none">
          <path d="M0 40 C 90 10, 170 60, 260 34 S 380 18, 400 28 L400 90 L0 90Z" fill="#f0a24a" />
          <path d="M0 52 C 110 22, 190 74, 290 46 S 380 40, 400 44 L400 90 L0 90Z" fill="#99c341" />
        </svg>
      </div>
      {cardView && <CardModal card={cardView.card} toySrc={cardView.toySrc} onClose={() => setCardView(null)} />}
      {scanning && <Scanner onFound={onScan} onClose={() => setScanning(false)} />}
      {picking && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="いるモンをえらぶ" onClick={() => setPicking(null)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: 0 }}>どの いるモンで たたかう？</h2>
            <p className="hint" style={{ margin: "4px 0 0" }}>あいて：{picking.name}</p>
            <div className="pick-list">
              {mine.map((m) => (
                <button key={m.id} className="mine" onClick={() => startBattle(picking, m)}>
                  <img src={m.toy} alt={m.name} />
                  <span className="mine-lv">Lv.{levelOf(m.xp)}</span>
                  <span className="mine-cap"><strong>{m.name}</strong></span>
                </button>
              ))}
            </div>
            <div className="row" style={{ justifyContent: "center" }}><button onClick={() => setPicking(null)}>やめる</button></div>
          </div>
        </div>
      )}
      {battle && <Battle you={battle.you} them={battle.them} xp={battle.xp} onResult={(g) => addXp(battle.mineId, g)} onClose={() => setBattle(null)} />}
    </div>
  );
}
