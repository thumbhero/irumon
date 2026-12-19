"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cutoutWhite } from "@/lib/client";
import { XP_LOSE, XP_WIN, levelOf, maxHp, powerBonus, progress } from "@/lib/level";

export type Fighter = { name: string; img: string; seed: string; lv: number };

type Phase = "intro" | "aim" | "youHit" | "wait" | "dodge" | "themHit" | "end";
type Pop = { side: "you" | "them"; text: string; key: number };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const power = (f: Fighter) => 10 + (hash(f.seed) % 5) + powerBonus(f.lv); // 10–14 base, fixed per character, + level
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One-phone battle against a friend's character (computer-controlled). Two timing taps:
// stop the marker in the middle to attack, tap when "よけて！" shows to dodge.
export function Battle({ you, them, xp, onResult, onClose }: {
  you: Fighter; them: Fighter; xp: number; onResult: (gain: number) => void; onClose: () => void;
}) {
  const HPS = { you: maxHp(you.lv), them: maxHp(them.lv) };
  const [gain, setGain] = useState<{ amount: number; before: number } | null>(null);
  const [hp, setHpState] = useState({ you: maxHp(you.lv), them: maxHp(them.lv) });
  const hpRef = useRef({ you: maxHp(you.lv), them: maxHp(them.lv) });
  const setHp = (v: { you: number; them: number }) => { hpRef.current = v; setHpState(v); };
  const [phase, setPhase] = useState<Phase>("intro");
  const [msg, setMsg] = useState(`${them.name}が あらわれた！`);
  const [pos, setPos] = useState(0);
  const [hit, setHit] = useState<"you" | "them" | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [winner, setWinner] = useState<"you" | "them" | null>(null);
  const [fx, setFx] = useState<{ side: "you" | "them"; word: string; crit: boolean; key: number } | null>(null);
  const [cut, setCut] = useState<{ you?: string; them?: string }>({});
  const posRef = useRef(0);
  const phaseRef = useRef<Phase>("intro");
  const dodgeAt = useRef(0);
  const early = useRef(false);
  const alive = useRef(true);
  const n = useRef(0);

  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const pop = (side: "you" | "them", text: string) => {
    const key = ++n.current;
    setPops((v) => [...v, { side, text, key }]);
    setTimeout(() => setPops((v) => v.filter((x) => x.key !== key)), 1100);
  };

  useEffect(() => () => { alive.current = false; }, []);

  // Stand the characters on the stage: remove their white studio backgrounds when possible.
  useEffect(() => {
    cutoutWhite(you.img, 480).then((u) => setCut((c) => ({ ...c, you: u }))).catch(() => {});
    cutoutWhite(them.img, 480).then((u) => setCut((c) => ({ ...c, them: u }))).catch(() => {});
  }, [you.img, them.img]);

  const spark = (side: "you" | "them", word: string, crit = false) => {
    const key = ++n.current;
    setFx({ side, word, crit, key });
    setTimeout(() => setFx((f) => (f?.key === key ? null : f)), 700);
  };

  // marker sweep while aiming
  useEffect(() => {
    if (phase !== "aim") return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const x = ((t - t0) / 900) % 2; // one sweep ≈ 0.9 s
      posRef.current = x < 1 ? x : 2 - x;
      setPos(posRef.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const start = useCallback(() => {
    setHp({ you: maxHp(you.lv), them: maxHp(them.lv) });
    setWinner(null);
    setGain(null);
    setMsg("まんなかで とめて こうげき！");
    go("aim");
  }, [you.lv, them.lv]);

  useEffect(() => {
    const t = setTimeout(start, 1400);
    return () => clearTimeout(t);
  }, [start]);

  async function enemyTurn(cur: { you: number; them: number }) {
    go("wait");
    early.current = false;
    setMsg(`${them.name}の こうげき…`);
    await sleep(700 + Math.random() * 900);
    if (!alive.current) return;
    dodgeAt.current = performance.now();
    go("dodge");
    setMsg("よけて！");
    await sleep(750);
    if (!alive.current || phaseRef.current !== "dodge") return;
    resolveDodge(cur, null); // no tap
  }

  function resolveDodge(cur: { you: number; them: number }, dt: number | null) {
    go("themHit");
    let dmg = Math.round(power(them) * (0.55 + Math.random() * 0.45));
    if (early.current || (dt !== null && dt < 120)) { setMsg("はやすぎ！"); }
    else if (dt !== null && dt < 450) { dmg = 0; setMsg("ひらり！ よけた！"); }
    else if (dt !== null) { dmg = Math.round(dmg / 2); setMsg("ちょっと よけた！"); }
    else setMsg("ポカッ！");
    if (dmg > 0) { setHit("you"); pop("you", `-${dmg}`); spark("you", dmg >= 10 ? "ドカッ" : "ポカッ"); } else pop("you", "ミス");
    const next = { ...cur, you: Math.max(0, cur.you - dmg) };
    setHp(next);
    setTimeout(() => {
      if (!alive.current) return;
      setHit(null);
      if (next.you <= 0) { setWinner("them"); setMsg(`${them.name}の かち！`); finish(false); go("end"); }
      else { setMsg("まんなかで とめて こうげき！"); go("aim"); }
    }, 900);
  }

  const xpRef = useRef(xp);
  function finish(won: boolean) {
    const amount = won ? XP_WIN : XP_LOSE;
    setGain({ amount, before: xpRef.current });
    xpRef.current += amount;
    onResult(amount);
  }

  function tap() {
    const p = phaseRef.current;
    if (p === "aim") {
      const acc = 1 - Math.abs(posRef.current - 0.5) * 2; // 1 = dead center
      const crit = acc > 0.9;
      const dmg = Math.max(2, Math.round(power(you) * (0.35 + 0.85 * acc) * (crit ? 1.5 : 1)));
      go("youHit");
      setMsg(crit ? "クリティカル！" : acc > 0.6 ? "ドーン！" : "ぺちっ");
      setHit("them");
      pop("them", `-${dmg}`);
      spark("them", crit ? "クリティカル" : acc > 0.6 ? "ドーン" : "ぺちっ", crit);
      const next = { ...hpRef.current, them: Math.max(0, hpRef.current.them - dmg) };
      setHp(next);
      setTimeout(() => {
        if (!alive.current) return;
        setHit(null);
        if (next.them <= 0) { setWinner("you"); setMsg(`${you.name}の かち！`); finish(true); go("end"); }
        else enemyTurn(next);
      }, 900);
    } else if (p === "wait") {
      early.current = true; // tapped before the cue: no dodge this time
    } else if (p === "dodge") {
      const dt = performance.now() - dodgeAt.current;
      resolveDodge(hpRef.current, early.current ? null : dt);
    }
  }

  const pct = (side: "you" | "them") => Math.round((hp[side] / HPS[side]) * 100);
  const tone = (side: "you" | "them") => (hp[side] / HPS[side] > 0.5 ? "ok" : hp[side] / HPS[side] > 0.2 ? "mid" : "low");
  const label = phase === "aim" ? "こうげき！" : phase === "dodge" ? "よける！" : phase === "wait" ? "かまえて…" : "…";

  const fighter = (side: "you" | "them", f: Fighter) => {
    const src = cut[side];
    const lunge = (side === "you" && phase === "youHit") || (side === "them" && phase === "dodge");
    return (
      <div className={`bt-spot ${side}`}>
        <div className="bt-plat" aria-hidden="true" />
        <div className={`bt-fig ${hit === side ? "hit" : ""} ${winner && winner !== side ? "down" : ""} ${lunge ? "lunge" : ""} ${src ? "cut" : "boxed"}`}>
          <img src={src || f.img} alt={f.name} draggable={false} />
          {side === "them" && (phase === "wait" || phase === "dodge") && <span className={`bt-warn ${phase === "dodge" ? "now" : ""}`} aria-hidden="true">!</span>}
          {fx?.side === side && (
            <span key={fx.key} className={`bt-spark ${fx.crit ? "crit" : ""}`} aria-hidden="true">
              <svg viewBox="0 0 100 100"><path d="M50 2 61 32 94 22 72 47 98 66 64 66 66 98 47 74 24 96 30 64 2 58 30 44 10 18 40 30Z" /></svg>
              <em>{fx.word}</em>
            </span>
          )}
          {pops.filter((x) => x.side === side).map((x) => <b key={x.key} className="bt-pop">{x.text}</b>)}
        </div>
      </div>
    );
  };

  const plate = (side: "you" | "them", f: Fighter) => (
    <div className={`bt-plate ${side}`}>
      <div className="bt-plate-top">
        <span className="bt-tag">{side === "you" ? "じぶん" : "あいて"}</span>
        <strong>{f.name}</strong>
        <span className="bt-lv">Lv.{f.lv}</span>
      </div>
      <div className="bt-bar"><i className={tone(side)} style={{ width: `${pct(side)}%` }} /></div>
      <span className="bt-num">HP {hp[side]}<small>/{HPS[side]}</small></span>
    </div>
  );

  return (
    <div className={`modal battle ${hit ? "shake" : ""}`} role="dialog" aria-modal="true" aria-label="たいせん">
      <div className="bt">
        <div className="bt-stage">
          <div className="bt-sky" aria-hidden="true"><span className="c1" /><span className="c2" /><span className="sun" /></div>
          <button className="bt-x" aria-label="やめる" onClick={onClose}>×</button>
          {plate("them", them)}
          {fighter("them", them)}
          {fighter("you", you)}
          {plate("you", you)}
          {phase === "intro" && (
            <div className="bt-vs" aria-hidden="true">
              <span className="l">{you.name}</span><b>VS</b><span className="r">{them.name}</span>
            </div>
          )}
          {winner === "you" && <div className="bt-confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, k) => <i key={k} style={{ ["--x" as string]: `${(k * 37) % 100}%`, ["--d" as string]: `${(k % 7) * 0.12}s`, ["--c" as string]: ["#e97d32", "#99c341", "#f9d648", "#275a58", "#f2a7b8"][k % 5] }} />)}</div>}
        </div>

        <div className="bt-box">
          <p className="bt-msg" role="status" aria-live="polite">{msg}</p>
          {phase === "end" ? (
            <div className="bt-end">
              <p className={`bt-result ${winner}`}>{winner === "you" ? "🏅 やったね！" : "おしい！ もう一回？"}</p>
              {gain && (() => {
                const before = levelOf(gain.before), after = progress(gain.before + gain.amount);
                return (
                  <div className="bt-xp">
                    <div className="bt-xp-top">
                      <span>けいけんち <b>+{gain.amount}</b></span>
                      <span className="bt-lv">Lv.{after.lv}</span>
                    </div>
                    <div className="bt-xp-bar"><i style={{ width: `${Math.round(after.ratio * 100)}%` }} /></div>
                    {after.lv > before ? <p className="bt-lvup">レベルアップ！ Lv.{before} → Lv.{after.lv}</p>
                      : <p className="bt-xp-note">{after.toNext > 0 ? `つぎのレベルまで あと ${after.toNext}` : "さいこうレベル！"}</p>}
                  </div>
                );
              })()}
              <div className="bt-end-row">
                <button className="bt-btn small" onClick={start}>もう一回</button>
                <button className="bt-ghost" onClick={onClose}>おわる</button>
              </div>
            </div>
          ) : (
            <>
              <div className={`bt-meter ${phase === "aim" ? "" : "off"}`} aria-hidden="true">
                <span className="z2" /><span className="z1" />
                <span className="tick" style={{ left: "25%" }} /><span className="tick" style={{ left: "75%" }} />
                <i style={{ left: `${pos * 100}%` }} />
              </div>
              <button className={`bt-btn ${phase === "dodge" ? "cue" : ""} ${phase === "wait" ? "wait" : ""}`}
                disabled={phase === "intro" || phase === "youHit" || phase === "themHit"} onPointerDown={tap}>
                {label}
              </button>
              <p className="bt-tip">{phase === "aim" ? "黄色のまんなかで とめよう" : phase === "wait" || phase === "dodge" ? "「！」が光ったら すぐタップ" : "\u00a0"}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
