// Browser-side image helpers: resize, capture, crop for the gallery, thumbnails.
import { BLOCKING_RISKS, BLUR_RISKS, type Analysis, type Box, type Risk, type RiskType } from "@/lib/prompts";

export type Photo = { dataUrl: string; b64: string; w: number; h: number };

function fromCanvas(c: HTMLCanvasElement): Photo {
  const dataUrl = c.toDataURL("image/jpeg", 0.88);
  return { dataUrl, b64: dataUrl.split(",")[1], w: c.width, h: c.height };
}

export async function resize(file: File): Promise<Photo> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return fromCanvas(c);
}

// Grab the current camera frame (max 1024px). Re-encoding also drops any metadata.
export function captureVideo(v: HTMLVideoElement, mirror = false): Photo {
  const k = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  const g = c.getContext("2d")!;
  if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0, c.width, c.height);
  return fromCanvas(c);
}

export type GalleryCrop = {
  dataUrl: string;
  inside: Risk[];       // risks that remain inside the published crop
  blurred: RiskType[];  // pixelated automatically
  warnings: RiskType[]; // inside and not pixelated
  excluded: RiskType[]; // cut away by the crop
};

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// The public gallery only gets the area around the face-like object (20% margin, 3:4), so passers-by,
// plates, addresses and the like in the background are cut away. Anything sensitive left inside is
// pixelated before upload, including logos and car emblems on the object itself.
export async function cropForGallery(p: Photo, a: Analysis): Promise<GalleryCrop> {
  const box = a.faceBox;
  const img = await loadImage(p.dataUrl);
  const W = img.width, H = img.height, R = 3 / 4;
  let x: number, y: number, w: number, h: number;
  if (box) {
    w = box.w * W * 1.4; h = box.h * H * 1.4;
    const cx = (box.x + box.w / 2) * W, cy = (box.y + box.h / 2) * H;
    if (w / h > R) h = w / R; else w = h * R;
    x = cx - w / 2; y = cy - h / 2;
  } else {
    h = H * 0.7; w = h * R;
    if (w > W * 0.9) { w = W * 0.9; h = w / R; }
    x = (W - w) / 2; y = (H - h) / 2;
  }
  if (w > W) { w = W; h = w / R; }
  if (h > H) { h = H; w = h * R; }
  x = Math.min(Math.max(0, x), W - w);
  y = Math.min(Math.max(0, y), H - h);
  const cr: Box = { x: x / W, y: y / H, w: w / W, h: h / H };

  const out = Math.min(900, Math.round(w));
  const c = document.createElement("canvas");
  c.width = out;
  c.height = Math.round(out / R);
  const g = c.getContext("2d")!;
  g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);

  const inside: Risk[] = [], blurred: RiskType[] = [], warnings: RiskType[] = [], excluded: RiskType[] = [];
  for (const r of a.risks) {
    const isIn = r.box ? overlap(r.box, cr) > 0 : r.inFaceBox;
    if (!isIn) { excluded.push(r.type); continue; }
    inside.push({ ...r, inFaceBox: true });
    if (r.box && BLUR_RISKS.includes(r.type)) {
      // region in crop pixels, padded 15%
      const pw = r.box.w * 0.15, ph = r.box.h * 0.15;
      const rx = Math.max(cr.x, r.box.x - pw), ry = Math.max(cr.y, r.box.y - ph);
      const rx2 = Math.min(cr.x + cr.w, r.box.x + r.box.w + pw), ry2 = Math.min(cr.y + cr.h, r.box.y + r.box.h + ph);
      const sx = ((rx - cr.x) / cr.w) * c.width, sy = ((ry - cr.y) / cr.h) * c.height;
      const sw = ((rx2 - rx) / cr.w) * c.width, sh = ((ry2 - ry) / cr.h) * c.height;
      if (sw > 2 && sh > 2) {
        const tile = Math.max(10, Math.round(Math.max(sw, sh) / 10));
        const t = document.createElement("canvas");
        t.width = Math.max(1, Math.round(sw / tile));
        t.height = Math.max(1, Math.round(sh / tile));
        t.getContext("2d")!.drawImage(c, sx, sy, sw, sh, 0, 0, t.width, t.height);
        g.imageSmoothingEnabled = false;
        g.drawImage(t, 0, 0, t.width, t.height, sx, sy, sw, sh);
        g.imageSmoothingEnabled = true;
        blurred.push(r.type);
        continue;
      }
    }
    if (!BLOCKING_RISKS.includes(r.type)) warnings.push(r.type);
  }
  const uniq = <T,>(v: T[]) => [...new Set(v)];
  return {
    dataUrl: c.toDataURL("image/jpeg", 0.88),
    inside, blurred: uniq(blurred), warnings: uniq(warnings), excluded: uniq(excluded),
  };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    // Remote images (e.g. Vercel Blob) must be CORS-loaded so canvas can read their pixels.
    if (/^https?:/.test(src) && !src.startsWith(location.origin)) i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

export async function toJpegB64(src: string, max = 1024): Promise<string> {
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


// Small square thumbnail for "my page" (kept in localStorage, so it must stay small).
export async function thumb(src: string, size = 280): Promise<string> {
  const img = await loadImage(src);
  const s = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, size, size);
  g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.8);
}

// Hide brand logos and car emblems in the reference photo before it goes to the image model,
// so there is nothing to copy. Coarse pixelation with generous padding (boxes from the model are rough).
export async function maskLogos(p: Photo, a: Analysis): Promise<Photo> {
  const boxes = a.risks.filter((r) => r.type === "logo" && r.box).map((r) => r.box!) as Box[];
  if (boxes.length === 0) return p;
  const img = await loadImage(p.dataUrl);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  for (const b of boxes) {
    const pw = b.w * 0.25, ph = b.h * 0.25;
    const x = Math.max(0, (b.x - pw) * c.width), y = Math.max(0, (b.y - ph) * c.height);
    const w = Math.min(c.width - x, (b.w + 2 * pw) * c.width), h = Math.min(c.height - y, (b.h + 2 * ph) * c.height);
    if (w < 2 || h < 2) continue;
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(w / Math.max(8, w / 5)));
    t.height = Math.max(1, Math.round(h / Math.max(8, h / 5)));
    t.getContext("2d")!.drawImage(c, x, y, w, h, 0, 0, t.width, t.height);
    g.imageSmoothingEnabled = true; // soft blocks read as "plain surface" rather than a pattern
    g.drawImage(t, 0, 0, t.width, t.height, x, y, w, h);
  }
  return fromCanvas(c);
}

// Make the studio background of a generated character transparent, so it can sit inside a scene.
// Region-grows from the border through light, low-saturation pixels that change smoothly
// (handles white, light-grey gradients and soft floor shadows), then feathers the edge.
export async function cutoutWhite(src: string, size = 512): Promise<string> {
  const img = await loadImage(src);
  const k = Math.min(1, size / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * k)), H = Math.max(1, Math.round(img.height * k));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), p = d.data;
  const light = (q: number) => {
    const i = q * 4, r = p[i], gg = p[i + 1], b = p[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    return mn > 170 && mx - mn < 28;
  };
  const near = (q1: number, q2: number) => {
    const i = q1 * 4, j = q2 * 4;
    return Math.max(Math.abs(p[i] - p[j]), Math.abs(p[i + 1] - p[j + 1]), Math.abs(p[i + 2] - p[j + 2])) < 10;
  };
  const seen = new Uint8Array(W * H), stack: number[] = [];
  const seed = (q: number) => { if (light(q)) stack.push(q, q); };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (stack.length) {
    const from = stack.pop()!, q = stack.pop()!;
    if (seen[q] || !light(q) || !near(q, from)) continue;
    seen[q] = 1;
    const x = q % W, y = (q / W) | 0;
    if (x > 0) stack.push(q - 1, q);
    if (x < W - 1) stack.push(q + 1, q);
    if (y > 0) stack.push(q - W, q);
    if (y < H - 1) stack.push(q + W, q);
  }
  for (let q = 0; q < W * H; q++) {
    if (seen[q]) { p[q * 4 + 3] = 0; continue; }
    const x = q % W, y = (q / W) | 0;
    const nb = (x > 0 && seen[q - 1]) || (x < W - 1 && seen[q + 1]) || (y > 0 && seen[q - W]) || (y < H - 1 && seen[q + W]);
    if (nb) p[q * 4 + 3] = 150;
  }
  g.putImageData(d, 0, 0);
  // crop to the solid part (ignore stray specks)
  const rowN = new Array(H).fill(0), colN = new Array(W).fill(0);
  for (let q = 0; q < W * H; q++) if (p[q * 4 + 3] > 200) { rowN[(q / W) | 0]++; colN[q % W]++; }
  const ys = rowN.map((n, i) => (n > 3 ? i : -1)).filter((i) => i >= 0);
  const xs = colN.map((n, i) => (n > 3 ? i : -1)).filter((i) => i >= 0);
  if (!ys.length || !xs.length) return c.toDataURL("image/png");
  const x0 = Math.max(0, xs[0] - 2), y0 = Math.max(0, ys[0] - 2);
  const x1 = Math.min(W, xs[xs.length - 1] + 3), y1 = Math.min(H, ys[ys.length - 1] + 3);
  const o = document.createElement("canvas");
  o.width = x1 - x0;
  o.height = y1 - y0;
  o.getContext("2d")!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}
