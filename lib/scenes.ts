// Example lifestyle photos for the goods section. Generated once by the owner from /admin,
// using the two example characters as references, then shown to everyone.

export const SCENE_IDS = ["sticker", "acrylic", "plush", "kit", "trade"] as const;
export type SceneId = (typeof SCENE_IDS)[number];

const COINS = "/examples/coins-plush.jpg"; // rainbow plush with 10-yen coin eyes
const BOX = "/examples/banana-figure.jpg"; // pink banana-print cardboard box figure

const COMMON =
  "Photorealistic lifestyle photograph, natural light, shallow depth of field, warm and cozy, looks like a real product photo taken at home. " +
  "Keep the character design exactly as in the reference image (same colors, face and shape). " +
  "No brand names, no logos, no readable text, no human faces. Square composition.";

export const SCENES: Record<SceneId, { label: string; refs: string[]; prompt: string }> = {
  sticker: {
    label: "ステッカー（仕事机のノートPC）",
    refs: [COINS],
    prompt:
      "A real work desk by a window. An open silver laptop seen at an angle; on the laptop lid is a glossy die-cut vinyl sticker of the character from the reference image, with a thin white border. Around it: a ceramic coffee mug, an open notebook with a pen, a small potted plant.",
  },
  acrylic: {
    label: "アクリルスタンド（書斎の机）",
    refs: [BOX],
    prompt:
      "A small clear acrylic standee of the character from the reference image, printed on transparent acrylic with a clear acrylic base, standing on a light wooden desk next to a pencil cup, a small succulent and a stack of books. Side window light makes soft reflections on the acrylic edges.",
  },
  plush: {
    label: "ぬいぐるみ（リビングのソファ）",
    refs: [COINS],
    prompt:
      "A bright, lived-in living room. A soft plush toy of the character from the reference image, made of real fleece fabric with visible stitching, sitting on a beige fabric sofa between two plain throw pillows and a knitted blanket. A side table with a cup of tea, afternoon sun through the window.",
  },
  kit: {
    label: "手づくりキット（ダイニングテーブル）",
    refs: [BOX],
    prompt:
      "Top-down view of a wooden family dining table. An adult's hands and a small child's hands sewing a felt plush of the character from the reference image together, half finished. Around it: cut felt pieces, white stuffing, colorful thread spools, child-safe scissors, a paper pattern sheet and an open craft kit box. Only hands are visible.",
  },
  trade: {
    label: "交換カード（カフェのテーブル）",
    refs: [COINS, BOX],
    prompt:
      "A café table. Two children's hands each holding a collectible trading card and swapping them across the table: one card shows the character from the first reference image, the other shows the character from the second reference image. Cards have rounded corners and a simple colorful frame. On the table: a glass of orange juice, a small card binder and a few more cards. Only hands are visible.",
  },
};

export const scenePrompt = (id: SceneId) => `${SCENES[id].prompt} ${COMMON}`;
