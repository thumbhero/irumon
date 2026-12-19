export const FINISHES = {
  mitate: {
    label: "見立て",
    prompt: "",
  },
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
export const DEFAULT_FINISH: Finish = "mitate";
export const ARRANGE_FINISHES: Finish[] = ["figure", "sofubi", "plush", "clay"];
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
  mitate: Mitate;       // how to read the face, for the 見立て mode
  faceBox: Box | null; // where the face-like object is, as fractions of the photo
  risks: Risk[];
};

export type Box = { x: number; y: number; w: number; h: number };

export type Mitate = {
  eyes: string;
  mouth: string;
  otherParts: string;
  silhouette: string;
  rotation: 0 | 90 | 180 | 270;
  limbs: string;
  brandMarks: string;
};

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
  "mitate": {
    "eyes": "exactly which existing things in the photo are the eyes, with their shape, size, color and position, e.g. 'the two round black holes in the upper half of the box front; the left one smaller and slightly higher'",
    "mouth": "exactly which existing thing is the mouth and its expression, or 'none'",
    "otherParts": "existing things that read as nose, ears, brows, hair, cheeks, arms, legs, tail or antennae, or 'none'",
    "silhouette": "which object or structure forms the head/body outline, and where to cut it out from the background",
    "rotation": 0,
    "limbs": "'none needed', or 'use existing: ...', or 'add minimal: ...' only if it cannot stand as a character without them",
    "brandMarks": "every brand name, company logo, trademark and car-maker emblem or badge visible on the object, or 'none'"
  },
  "faceBox": { "x": 0.0, "y": 0.0, "w": 0.0, "h": 0.0 },
  "risks": [ { "type": "logo", "inFaceBox": true, "box": { "x": 0.0, "y": 0.0, "w": 0.0, "h": 0.0 } } ]
}

Rules:
- If the face-like thing is an actual human face, set isHumanFace to true.
- If nothing looks like a face, set found to false but still fill every field for the most interesting object.
- mitate (見立て): reveal the character that is already in the photo; discover it, don't invent it. Anything can be a face part: holes, screws, windows, buttons, lights, patterns, stains, scratches, shadows, reflections, bumps, gaps, plants, stones, food, tableware, symbols, or a chance arrangement of several objects; shapes need not be round. Two marks above and one below is a strong cue, but not required. Also consider whether rotating the photo 90/180/270 degrees makes the face read more naturally (rotation is clockwise degrees, else 0). If several readings are possible, choose the most natural one that needs the least editing. Describe only what is really there; keep asymmetry and irregularity.
- faceBox: the tight bounding box of the face-like object only, as fractions of the whole photo (x, y = top-left corner; w, h = size; all between 0 and 1).
- risks: list everything in the photo that must not appear in a public gallery, using only these types: face (any real human face, including reflections), child (any child or part of one), license_plate, address (addresses, shipping labels, house numbers, mail), name (names, name tags, ID cards), screen (computer/phone/TV screens with content), document (papers with readable text), qr (QR codes or barcodes), logo (brand names, logos, trademarks, car-maker emblems and badges), location (landmarks, street signs or views that reveal the place), inappropriate (sexual, violent, hateful or otherwise offensive content). For each, set inFaceBox to true if any part of it lies inside faceBox expanded by 20% on every side, and give box: its bounding box as fractions of the whole photo (be generous rather than tight). List each separate item on its own (two plates = two entries). Use an empty list if there is nothing.
- The character must stay recognizable as this object (identity, material, colors, the parts that form the face), but its shape and layout may be freely reimagined to be as charming as possible.`;


const NO_BRANDS =
  "Remove every brand name, company logo, trademark and car-maker emblem or badge (on vehicles, products, packaging, signs, clothing), replacing each with plain surface of the same material and color. Do not add any.";

// Condensed from the designer's 見立て instruction. Reveal, don't create; keep the photo's parts as they are.
function mitatePrompt(a: Analysis, variation: boolean) {
  const m = a.mitate;
  const rot = m.rotation ? `Rotate the subject ${m.rotation} degrees clockwise so the face reads naturally. ` : "";
  return [
    `This photo hides a face (pareidolia) in: ${a.objectEn}. Reveal the creature that is already there rather than inventing a new one: discover, don't create.`,
    `The face reading: eyes = ${m.eyes}. Mouth = ${m.mouth}. Other parts = ${m.otherParts}. Silhouette = ${m.silhouette}. ${rot}`,
    `Priorities, highest first, never sacrificing a higher one for a lower one: (1) the fun of the original reading: anyone comparing with the photo instantly sees which part became what; (2) exact match of shape, size, position, angle and spacing of those parts, keeping asymmetry, distortion and irregularity; (3) the object's real material, color, texture, wear and reflections (${a.material}): wood stays wood, metal stays metal, food stays food, never uniform plastic, clay, plush or anime style; (4) readable as a face; (5) feels alive; (6) charm.`,
    `Use the existing parts exactly as they are. The eyes are only the parts named above: draw nothing human or animal into them. The mouth is only the part named above: keep its original expression even if blank, surprised, puzzled or a little scary. Add no nose, ears, brows, hair or cheeks unless something in the photo already looks like them.`,
    `Body: ${m.limbs}. Prefer existing parts as limbs. Add limbs only if needed to read as a creature; if added, keep them small, simple, in the same material and color, less noticeable than the face. No human hands, gloves, shoes, clothes or accessories. A face-only, floating, four-legged, plant-like or machine-like creature is fine.`,
    NO_BRANDS,
    `Keep other non-brand patterns, numbers and symbols where they are, without straightening them.`,
    `Edit as little as possible: if cutting the object out onto white already makes a character, stop there.`,
    variation
      ? `This is another take: if a different natural reading or cut-out of the same face exists, use it; otherwise vary only the outline of the cut-out and whether minimal limbs appear.`
      : ``,
    `Output one creature only, whole and centered with even margins on a plain white background, with an optional soft contact shadow. No text, names, logos, frames or decorative backgrounds.`,
  ].filter(Boolean).join(" ");
}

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
  if (finish === "mitate") return mitatePrompt(a, variation);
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
    mitate: parseMitate(r.mitate),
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


export function parseMitate(v: unknown): Mitate {
  const m = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const t = (x: unknown, d: string) => (typeof x === "string" && x.trim() ? x.slice(0, 400) : d);
  const r = Number(m.rotation);
  return {
    eyes: t(m.eyes, "the two most eye-like marks in the photo"),
    mouth: t(m.mouth, "none"),
    otherParts: t(m.otherParts, "none"),
    silhouette: t(m.silhouette, "the object that carries the face"),
    rotation: (r === 90 || r === 180 || r === 270 ? r : 0) as Mitate["rotation"],
    limbs: t(m.limbs, "none needed"),
    brandMarks: t(m.brandMarks, "none"),
  };
}
