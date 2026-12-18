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
};

export const ANALYZE_PROMPT = `You are the character designer of "いるもん", a service that finds faces hidden in everyday objects (pareidolia) and turns them into toy characters.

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
  "mood": "one English word for its expression"
}

Rules:
- If the face-like thing is an actual human face, set isHumanFace to true.
- If nothing looks like a face, set found to false but still fill every field for the most interesting object.
- The character must stay recognizable as this object (identity, material, colors, the parts that form the face), but its shape and layout may be freely reimagined to be as charming as possible.`;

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
  const pose = variation
    ? POSES[Math.floor(Math.random() * POSES.length)]
    : "";
  return [
    `Use the reference photo as inspiration, not as a template.`,
    `Create one adorable toy character that is clearly born from this object: ${a.objectEn}.`,
    `Material and colors to keep: ${a.material}.`,
    `Face: ${a.faceParts}. Keep these parts as the character's face, but they may move or be resized for the best expression.`,
    `Character concept: ${a.concept}.`,
    variation
      ? `Make this a fresh variation: new body shape and proportions, pose: ${pose}.`
      : `Expression: ${a.mood}.`,
    `Render it as ${FINISHES[finish].prompt}, translating the object's surface into this toy finish while keeping its recognizable colors, markings and parts.`,
    `Short stubby limbs that grow naturally from the body in a matching material. One character only, full body, centered.`,
    `Do not copy any printed text, brand names or logos from the photo onto the character; replace them with simple shapes or colors.`,
    `Keep the design original: avoid silhouettes or features that resemble existing famous characters or mascots (for example, round mouse-like ears on top of the head).`,
    `Clean white studio background, soft studio lighting, gentle contact shadow. No text, no logos, no watermark.`,
  ].join(" ");
}

// Second pass: put the finished toy back into the original photo as if it were really there.
export function buildCompositePrompt(a: Analysis) {
  return [
    `The first image is a real photo. The second image is a small collectible toy character that was designed from the ${a.objectEn} in that photo.`,
    `Edit the FIRST photo so that this exact toy (same shape, colors, face and finish as in the second image) appears physically present in the scene, as if someone placed a real toy there and took the picture.`,
    `Place it next to or in front of the ${a.objectEn}, standing on a plausible surface, at a believable small toy size, so the original object stays clearly visible.`,
    `Match the photo's perspective, lighting direction, color temperature, depth of field and grain; add a natural contact shadow and subtle reflections where appropriate.`,
    `Keep everything else in the photo unchanged. Do not add any text, frames, stickers or watermarks.`,
  ].join(" ");
}

const RATIOS: [string, number][] = [["1:1", 1], ["4:5", 0.8], ["3:4", 0.75], ["2:3", 2 / 3], ["9:16", 9 / 16], ["5:4", 1.25], ["4:3", 4 / 3], ["3:2", 1.5], ["16:9", 16 / 9]];
export function closestRatio(w: number, h: number): string {
  const r = w / h;
  let best = RATIOS[0];
  for (const x of RATIOS) if (Math.abs(Math.log(x[1] / r)) < Math.abs(Math.log(best[1] / r))) best = x;
  return best[0];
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
  };
}
