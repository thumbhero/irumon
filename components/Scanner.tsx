"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { cardIdFrom } from "@/lib/cards";

// Full-screen QR reader. Calls onFound once with a card id.
export function Scanner({ onFound, onClose }: { onFound: (id: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [msg, setMsg] = useState("カメラを準備しています…");
  const done = useRef(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let last = 0;
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d", { willReadFrequently: true })!;

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!v || v.readyState < 2 || t - last < 180 || done.current) return;
      last = t;
      const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * k);
      canvas.height = Math.round(v.videoHeight * k);
      g.drawImage(v, 0, 0, canvas.width, canvas.height);
      const code = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
      if (!code?.data) return;
      const id = cardIdFrom(code.data);
      if (id) { done.current = true; onFound(id); }
      else setMsg("いるモンのカードではないみたい");
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}); }
        setMsg("カードのQRコードを、わくの中に入れてね");
        raf = requestAnimationFrame(tick);
      } catch {
        setMsg("カメラが使えません。スマホのカメラアプリでQRを読みこんでもOK");
      }
    })();

    return () => { cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onFound]);

  return (
    <div className="modal scan" role="dialog" aria-modal="true" aria-label="QRを読む">
      <div className="scan-view">
        <video ref={video} playsInline muted />
        <div className="scan-frame" aria-hidden="true" />
        <button className="vf-close" aria-label="とじる" onClick={onClose}>×</button>
      </div>
      <p className="scan-msg" role="status">{msg}</p>
    </div>
  );
}
