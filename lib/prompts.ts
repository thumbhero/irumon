export const FINISHES = {
  figure: {
    label: "フィギュア",
    prompt:
      "a high-quality collectible designer vinyl figure: smooth sculpted volumes, subtle gloss, chunky rounded proportions",
  },
  sofubi: {
    label: "ソフビ",
    prompt:
      "a glossy Japanese soft-vinyl (sofubi) toy: hollow, slightly squishy-looking vinyl with soft shine and painted details",
  },
  plush: {
    label: "ぬいぐるみ",
    prompt:
      "a soft plush toy: fuzzy fabric and felt, visible stitched seams, embroidered details, stuffed and huggable",
  },
  clay: {
    label: "クレイ",
    prompt:
      "a handmade clay figure in a stop-motion style: matte clay with tiny fingerprints and sculpting marks",
  },
} as const;

export type Finish = keyof typeof FINISHES;
export const DEFAULT_FINISH: Finish = "figure";
export const isFinish = (v: unknown): v is Finish =>
  typeof v === "string" && v in FINISHES;

export type Analysis = {
  found: boolean;
  isHumanFace: boolean;
  object: string; // Japanese
  name: string; // Japanese
  personality: string; // Japanese
  catchphrase: string; // Japanese
  objectEn: string;
  material: string;
  faceParts: string;
  concept: string;
  mood: string;
  brandMarks: string;   // brand names / logos / car emblems to remove, with where they are
  faceBox: Box | null; // where the face-like object is, as fractions of the photo
  risks: Risk[];
};

export type Box = { x: number; y: number; w: number; h: number };


// Things that should not end up in the public gallery.
export const RISK_TYPES = [
  "face", "child", "license_plate", "address", "name", "screen", "document", "qr", "logo", "location", "inappropriate",
] as const;
export type RiskType = (typeof RISK_TYPES)[number];
export type Risk = { type: RiskType; inFaceBox: boolean; box?: Box | null };

export const RISK_LABELS: Record<RiskType, string> = {
  face: "人の顔",
  child: "子ども",
  license_plate: "ナンバープレート",
  address: "住所・宛名",
  name: "名前・名札",
  screen: "画面",
  document: "書類",
  qr: "QRコード・バーコード",
  logo: "商標・ロゴ",
  location: "場所がわかる景色",
  inappropriate: "不適切な内容",
};

// Types that get pixelated automatically when they fall inside the published crop.
export const BLUR_RISKS: RiskType[] = ["license_plate", "address", "name", "screen", "document", "qr", "logo", "location"];

// A face or a child inside the published crop blocks publishing outright.
export const BLOCKING_RISKS: RiskType[] = ["face", "child", "inappropriate"];

export const ANALYZE_PROMPT = `You are the character designer of "いるモン", a service that finds faces hidden in everyday objects (pareidolia) and turns them into toy characters.

Look at the photo and find the object that looks most like a face: two eye-like things and maybe a mouth-like thing (elevator buttons, outlets, lamps, a cut bell pepper, a thermometer, a desk leg, car fronts, stains).

Return JSON only, no markdown:
{
  "found": true,
  "isHumanFace": false,
  "object": "what the object is, natural Japanese, max 12 chars",
  "name": "cute Japanese character name tied to the object, kana preferred, 3-8 chars",
  "personality": "one humorous Japanese sentence tied to the object's real use and where it lives, max 50 chars",
  "catchphrase": "Japanese catchphrase, max 20 chars, no brackets",
  "objectEn": "the object in English, e.g. 'brushed stainless steel elevator button panel'",
  "material": "its material, colors and surface texture in English",
  "faceParts": "which parts act as eyes, mouth, etc., in English, e.g. 'the two round door-open/close buttons are the eyes, the glowing round 1 button is the mouth'",
  "concept": "an English description of a charming toy character born from this object: body shape (you may reshape it freely), proportions, limbs made of the same material, a pose and expression that fit its personality",
  "mood": "one English word for its expression",
  "brandMarks": "every brand name, company logo, trademark and car-maker emblem or badge visible in the photo, each with exactly where it is and what plain surface should replace it, e.g. 'the chrome winged emblem in the center of the front grille -> plain black grille mesh'; or 'none'",
  "faceBox": { "x": 0.0, "y": 0.0, "w": 0.0, "h": 0.0 },
  "risks": [ { "type": "logo", "inFaceBox": true, "box": { "x": 0.0, "y": 0.0, "w": 0.0, "h": 0.0 } } ]
}

Rules:
- If the face-like thing is an actual human face, set isHumanFace to true.
- If nothing looks like a face, set found to false but still fill every field for the most interesting object.
- Never write any brand, company, product or car-maker name in object, name, personality, catchphrase, objectEn, material, faceParts or concept. Use generic words instead (e.g. '赤いSUV' / 'a red SUV', not the maker or model name).
- faceBox: the tight bounding box of the face-like object only, as fractions of the whole photo (x, y = top-left corner; w, h = size; all between 0 and 1).
- risks: list everything in the photo that must not appear in a public gallery, using only these types: face (any real human face, including reflections), child (any child or part of one), license_plate, address (addresses, shipping labels, house numbers, mail), name (names, name tags, ID cards), screen (computer/phone/TV screens with content), document (papers with readable text), qr (QR codes or barcodes), logo (brand names, logos, trademarks, car-maker emblems and badges), location (landmarks, street signs or views that reveal the place), inappropriate (sexual, violent, hateful or otherwise offensive content). For each, set inFaceBox to true if any part of it lies inside faceBox expanded by 20% on every side, and give box: its bounding box as fractions of the whole photo (be generous rather than tight). List each separate item on its own (two plates = two entries). Use an empty list if there is nothing.
- The character must stay recognizable as this object (identity, material, colors, the parts that form the face), but its shape and layout may be freely reimagined to be as charming as possible.`;


const NO_BRANDS =
  "Remove every brand name, company logo, trademark and car-maker emblem or badge (on vehicles, products, packaging, signs, clothing), replacing each with plain surface of the same material and color. Do not add any.";

const POSES = [
  "waving one hand happily",
  "arms spread wide in surprise",
  "hands on hips, proud",
  "mid-jump with joy",
  "shy, hands together",
  "flexing tiny arms",
  "walking forward confidently",
  "sitting with legs stretched out",
];

export function buildCharacterPrompt(a: Analysis, finish: Finish, variation: boolean) {
  const pose = variation ? POSES[Math.floor(Math.random() * POSES.length)] : "";
  return [
    `Use the reference photo as inspiration, not as a template.`,
    `Create one adorable toy character that is clearly born from this object: ${a.objectEn}.`,
    `Material and colors to keep: ${a.material}.`,
    `Face: ${a.faceParts}. Keep these parts as the character's face, but they may move or be resized for the best expression.`,
    `Character concept: ${a.concept}.`,
    variation ? `Make this a fresh variation: new body shape and proportions, pose: ${pose}.` : `Expression: ${a.mood}.`,
    `Render it as ${FINISHES[finish].prompt}, translating the object's surface into this toy finish while keeping its recognizable colors, markings and parts.`,
    `Add limbs only if they help it read as a creature, in a matching material. One character only, full body, centered.`,
    NO_BRANDS,
    a.brandMarks && a.brandMarks !== "none"
      ? `Specifically remove these marks: ${a.brandMarks}. Areas that look pixelated or blurred in the photo were logos: render them as that plain surface, never as a logo.`
      : `Areas that look pixelated or blurred in the photo were logos: render them as plain surface, never as a logo.`,
    `Keep the design original: avoid silhouettes or features that resemble existing famous characters or mascots (for example, round mouse-like ears on top of the head).`,
    `Clean white studio background, soft studio lighting, gentle contact shadow. No text, no logos, no watermark.`,
  ].join(" ");
}

export function parseAnalysis(text: string): Analysis {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("no JSON in model output");
  const r = JSON.parse(m[0]);
  const s = (v: unknown, d = "") => (typeof v === "string" ? v.slice(0, 400) : d);
  return {
    found: r.found !== false,
    isHumanFace: r.isHumanFace === true,
    object: s(r.object),
    name: s(r.name, "ななしのかお"),
    personality: s(r.personality),
    catchphrase: s(r.catchphrase).replace(/^[「"]|[」"]$/g, ""),
    objectEn: s(r.objectEn, "an everyday object"),
    material: s(r.material),
    faceParts: s(r.faceParts),
    concept: s(r.concept),
    mood: s(r.mood, "happy"),
    brandMarks: s(r.brandMarks, "none"),
    faceBox: parseBox(r.faceBox),
    risks: parseRisks(r.risks),
  };
}

const n01 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : NaN);

export function parseBox(v: unknown): Box | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const x = n01(b.x), y = n01(b.y), w = n01(b.w), h = n01(b.h);
  if ([x, y, w, h].some(Number.isNaN) || w < 0.02 || h < 0.02) return null;
  return { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) };
}

export function parseRisks(v: unknown): Risk[] {
  if (!Array.isArray(v)) return [];
  const out: Risk[] = [];
  for (const r of v.slice(0, 20)) {
    const t = (r as { type?: unknown })?.type;
    if (typeof t === "string" && (RISK_TYPES as readonly string[]).includes(t)) {
      out.push({
        type: t as RiskType,
        inFaceBox: (r as { inFaceBox?: unknown }).inFaceBox !== false,
        box: parseBox((r as { box?: unknown }).box),
      });
    }
  }
  return out;
}
