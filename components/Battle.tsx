"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Fighter = { name: string; img: string; seed: string };

type Phase = "intro" | "aim" | "youHit" | "wait" | "dodge" | "themHit" | "end";
type Pop = { side: "you" | "them"; text: string; key: number };

const HP = 60;
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const power = (f: Fighter) => 10 + (hash(f.seed) % 5); // 10–14, fixed per character
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One-phone battle against a friend's character (computer-controlled). Two timing taps:
// stop the marker in the middle to attack, tap when "よけて！" shows to dodge.
export function Battle({ you, them, onClose }: { you: Fighter; them: Fighter; onClose: () => void }) {
  const [hp, setHpState] = useState({ you: HP, them: HP });
  const hpRef = useRef({ you: HP, them: HP });
  const setHp = (v: { you: number; them: number }) => { hpRef.current = v; setHpState(v); };
  const [phase, setPhase] = useState<Phase>("intro");
  const [msg, setMsg] = useState(`${them.name}が あらわれた！`);
  const [pos, setPos] = useState(0);
  const [hit, setHit] = useState<"you" | "them" | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [winner, setWinner] = useState<"you" | "them" | null>(null);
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
    setHp({ you: HP, them: HP });
    setWinner(null);
    setMsg("まんなかで とめて こうげき！");
    go("aim");
  }, []);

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
    if (dmg > 0) { setHit("you"); pop("you", `-${dmg}`); } else pop("you", "ミス");
    const next = { ...cur, you: Math.max(0, cur.you - dmg) };
    setHp(next);
    setTimeout(() => {
      if (!alive.current) return;
      setHit(null);
      if (next.you <= 0) { setWinner("them"); setMsg(`${them.name}の かち！`); go("end"); }
      else { setMsg("まんなかで とめて こうげき！"); go("aim"); }
    }, 900);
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
      const next = { ...hpRef.current, them: Math.max(0, hpRef.current.them - dmg) };
      setHp(next);
      setTimeout(() => {
        if (!alive.current) return;
        setHit(null);
        if (next.them <= 0) { setWinner("you"); setMsg(`${you.name}の かち！`); go("end"); }
        else enemyTurn(next);
      }, 900);
    } else if (p === "wait") {
      early.current = true; // tapped before the cue: no dodge this time
    } else if (p === "dodge") {
      const dt = performance.now() - dodgeAt.current;
      resolveDodge(hpRef.current, early.current ? null : dt);
    }
  }

  const bar = (v: number) => `${(v / HP) * 100}%`;
  const label = phase === "aim" ? "こうげき！" : phase === "dodge" || phase === "wait" ? "よける！" : "…";

  return (
    <div className="modal battle" role="dialog" aria-modal="true" aria-label="たいせん">
      <div className="bt">
        <button className="vf-close" aria-label="やめる" onClick={onClose}>×</button>
        <div className="bt-side them">
          <div className="bt-hp"><span>{them.name}</span><i style={{ width: bar(hp.them) }} /></div>
          <div className={`bt-fig ${hit === "them" ? "hit" : ""} ${winner === "you" ? "down" : ""} ${phase === "dodge" ? "lunge" : ""}`}>
            <img src={them.img} alt={them.name} />
            {pops.filter((x) => x.side === "them").map((x) => <b key={x.key} className="bt-pop">{x.text}</b>)}
          </div>
        </div>
        <p className="bt-msg" role="status" aria-live="polite">{msg}</p>
        <div className="bt-side you">
          <div className={`bt-fig ${hit === "you" ? "hit" : ""} ${winner === "them" ? "down" : ""} ${phase === "youHit" ? "lunge" : ""}`}>
            <img src={you.img} alt={you.name} />
            {pops.filter((x) => x.side === "you").map((x) => <b key={x.key} className="bt-pop">{x.text}</b>)}
          </div>
          <div className="bt-hp"><span>{you.name}</span><i style={{ width: bar(hp.you) }} /></div>
        </div>
        {phase === "end" ? (
          <div className="bt-ctl">
            <p className="bt-result">{winner === "you" ? "やったね！" : "おしい！ もう一回？"}</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="accent" onClick={start}>もう一回</button>
              <button onClick={onClose}>おわる</button>
            </div>
          </div>
        ) : (
          <div className="bt-ctl">
            <div className={`bt-meter ${phase === "aim" ? "" : "off"}`} aria-hidden="true">
              <span className="z2" /><span className="z1" /><i style={{ left: `${pos * 100}%` }} />
            </div>
            <button className={`bt-btn ${phase === "dodge" ? "cue" : ""}`} disabled={phase === "intro" || phase === "youHit" || phase === "themHit"} onPointerDown={tap}>
              {label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
