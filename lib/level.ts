// Levels earned by playing (stored with each character on this phone). Capped so a new
// character can still keep up with an old one.

export const MAX_LV = 10;
const NEED = [0, 30, 70, 120, 180, 250, 330, 420, 520, 630]; // total XP to reach Lv.1..10

export const XP_WIN = 30;
export const XP_LOSE = 15;

export function levelOf(xp = 0): number {
  let lv = 1;
  while (lv < MAX_LV && xp >= NEED[lv]) lv++;
  return lv;
}

// Progress inside the current level, 0..1 (1 at max level).
export function progress(xp = 0) {
  const lv = levelOf(xp);
  if (lv >= MAX_LV) return { lv, ratio: 1, toNext: 0 };
  const a = NEED[lv - 1], b = NEED[lv];
  return { lv, ratio: (xp - a) / (b - a), toNext: b - xp };
}

export const maxHp = (lv: number) => 60 + (lv - 1) * 4;     // 60 → 96
export const powerBonus = (lv: number) => (lv - 1) * 0.6;    // +0 → +5.4
