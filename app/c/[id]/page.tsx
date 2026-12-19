"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { addFriend, fetchCard, type Card } from "@/lib/cards";

// Opened when a card's QR code is read with the phone's normal camera app.
export default function CardPage() {
  const { id } = useParams<{ id: string }>();
  const [card, setCard] = useState<Card | null>(null);
  const [err, setErr] = useState("");
  const [state, setState] = useState<"idle" | "added" | "already">("idle");

  useEffect(() => {
    fetchCard(id).then(setCard).catch((e) => setErr((e as Error).message));
  }, [id]);

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="logo"><a href="/"><img src="/logo.png" alt="いるモン" width={1174} height={411} /></a></h1>
      </header>
      <main className="app-main">
        <section className="card friend-card">
          {err && <p className="err" role="alert">{err}</p>}
          {!card && !err && <p className="hint">よみこみ中…</p>}
          {card && (
            <>
              <p className="friend-lead">ともだちの いるモン</p>
              <img className="friend-toy" src={card.toyUrl} alt={card.name} />
              <h2 className="nm">{card.name}</h2>
              {card.object && <p className="hint" style={{ margin: 0 }}>もとは {card.object}</p>}
              {card.catchphrase && <p className="catch">「{card.catchphrase}」</p>}
              {state === "idle" ? (
                <button className="accent wide" onClick={() => setState(addFriend(card))}>ともだち図鑑に入れる</button>
              ) : (
                <>
                  <p className="ok-msg" role="status">{state === "added" ? `${card.name}が なかまになった！` : "もう図鑑にいるよ"}</p>
                  <a className="btn accent wide" href="/#me">図鑑を見る</a>
                </>
              )}
              <a className="btn wide" href="/">自分も いるモンを さがす</a>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
