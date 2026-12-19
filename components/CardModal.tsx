"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { cardLink, type Card } from "@/lib/cards";
import { loadImage } from "@/lib/client";

const W = 600, H = 860;

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// Draws the trading card as a PNG. `toySrc` should be same-origin or a data URL.
async function drawCard(card: Card, toySrc: string): Promise<string> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const font = (w: number, s: number) => `${w} ${s}px "Hiragino Maru Gothic ProN","Hiragino Sans","Noto Sans JP",system-ui,sans-serif`;

  g.fillStyle = "#f9d648"; rr(g, 0, 0, W, H, 36); g.fill();
  g.fillStyle = "#fffaf0"; rr(g, 18, 18, W - 36, H - 36, 26); g.fill();

  const [toy, logo, qr] = await Promise.all([
    loadImage(toySrc),
    loadImage("/logo.png").catch(() => null),
    QRCode.toDataURL(cardLink(card.id), { margin: 1, width: 300, color: { dark: "#275a58", light: "#ffffff" } }).then(loadImage),
  ]);

  if (logo) { const lw = 150, lh = (logo.height / logo.width) * lw; g.drawImage(logo, 40, 36, lw, lh); }
  g.fillStyle = "#275a58"; g.font = font(700, 22); g.textAlign = "right";
  g.fillText(`No.${card.id.slice(0, 4).toUpperCase()}`, W - 44, 66);

  // character
  const ix = 40, iy = 100, is = W - 80;
  g.save(); rr(g, ix, iy, is, is * 0.78, 22); g.clip();
  g.fillStyle = "#fff"; g.fillRect(ix, iy, is, is * 0.78);
  const s = Math.min(toy.width, toy.height * (1 / 0.78));
  const sw = s, sh = s * 0.78;
  g.drawImage(toy, (toy.width - sw) / 2, (toy.height - sh) / 2, sw, sh, ix, iy, is, is * 0.78);
  g.restore();

  // text
  let y = iy + is * 0.78 + 56;
  g.textAlign = "left"; g.fillStyle = "#1f2b2a"; g.font = font(900, 40);
  g.fillText(card.name, 44, y, W - 88);
  y += 36;
  g.fillStyle = "#6b7472"; g.font = font(500, 22);
  if (card.object) { g.fillText(`もとは ${card.object}`, 44, y, W - 88); y += 34; }
  if (card.catchphrase) {
    g.fillStyle = "#d9661c"; g.font = font(700, 24);
    for (const l of wrap(g, `「${card.catchphrase}」`, W - 88 - 170).slice(0, 2)) { g.fillText(l, 44, y); y += 32; }
  }

  // QR
  const q = 150, qx = W - 44 - q, qy = H - 44 - q;
  g.fillStyle = "#fff"; rr(g, qx - 8, qy - 8, q + 16, q + 16, 14); g.fill();
  g.drawImage(qr, qx, qy, q, q);
  g.fillStyle = "#275a58"; g.font = font(700, 18); g.textAlign = "left";
  g.fillText("読みこむと", 44, H - 70);
  g.fillText("なかまになるよ", 44, H - 46);
  return c.toDataURL("image/png");
}

export function CardModal({ card, toySrc, onClose }: { card: Card; toySrc: string; onClose: () => void }) {
  const [png, setPng] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  useEffect(() => {
    drawCard(card, toySrc).then(setPng).catch(() => setErr("カードを描けませんでした"));
  }, [card, toySrc]);

  async function share() {
    if (!png) return;
    try {
      const blob = await (await fetch(png)).blob();
      const file = new File([blob], `${card.name}-card.png`, { type: "image/png" });
      const data: ShareData = { title: card.name, text: `${card.name} #いるモン`, url: cardLink(card.id), files: [file] };
      if (navigator.canShare && !navigator.canShare(data)) delete data.files;
      await navigator.share(data);
    } catch {}
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={`${card.name}のカード`} onClick={onClose}>
      <div className="modal-body" onClick={(e) => e.stopPropagation()}>
        {png ? <img className="card-png" src={png} alt={`${card.name}のカード`} /> : <div className="card-png card-wait">{err || "カードを作っています…"}</div>}
        <p className="hint" style={{ textAlign: "center", margin: "8px 0 0" }}>ともだちに「QRを読む」で読みこんでもらおう。画像は長押しで保存できます。</p>
        <div className="row" style={{ justifyContent: "center" }}>
          {canShare && <button className="accent" disabled={!png} onClick={share}>シェア</button>}
          {png && <a className="btn" href={png} download={`${card.name}-card.png`}>保存</a>}
          <button onClick={onClose}>とじる</button>
        </div>
      </div>
    </div>
  );
}
