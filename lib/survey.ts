// Optional, anonymous parent survey shown on マイページ. Shared by client and server.

export type Question = {
  id: string; label: string; multi: boolean; options: { id: string; label: string }[];
  // shown only when an earlier answer matches
  when?: { q: string; in: string[] };
};

export const SURVEY: Question[] = [
  { id: "who", label: "どなたが使いますか", multi: false, options: [
    { id: "parent", label: "子どもといっしょに（保護者）" }, { id: "self", label: "自分で楽しむ（子どもはいない）" },
  ] },
  { id: "age", label: "あなたの年代", multi: false, options: [
    { id: "20s", label: "20代" }, { id: "30s", label: "30代" }, { id: "40s", label: "40代" }, { id: "50s", label: "50代以上" },
  ] },
  { id: "kids", label: "お子さまの人数", multi: false, when: { q: "who", in: ["parent"] }, options: [
    { id: "1", label: "1人" }, { id: "2", label: "2人" }, { id: "3", label: "3人以上" },
  ] },
  { id: "stage", label: "お子さまの年齢（いくつでも）", multi: true, when: { q: "who", in: ["parent"] }, options: [
    { id: "preschool", label: "未就学（〜6歳）" }, { id: "lower", label: "小学1〜3年" }, { id: "upper", label: "小学4〜6年" }, { id: "junior", label: "中学生以上" },
  ] },
  { id: "art", label: "お子さまの、絵やものづくりへの関心", multi: false, when: { q: "who", in: ["parent"] }, options: [
    { id: "5", label: "とても高い" }, { id: "4", label: "高い" }, { id: "3", label: "ふつう" }, { id: "2", label: "あまりない" }, { id: "1", label: "わからない" },
  ] },
  { id: "future", label: "お子さまに伸ばしてほしい方向（いくつでも）", multi: true, when: { q: "who", in: ["parent"] }, options: [
    { id: "art", label: "アート・デザイン" }, { id: "make", label: "ものづくり・エンジニア" }, { id: "science", label: "科学・自然" },
    { id: "story", label: "お話・キャラクターづくり" }, { id: "biz", label: "ビジネス・起業" }, { id: "sports", label: "スポーツ・音楽" }, { id: "undecided", label: "まだ決めていない" },
  ] },
  { id: "selfArt", label: "ご自身の、絵やものづくりへの関心", multi: false, when: { q: "who", in: ["self"] }, options: [
    { id: "5", label: "とても高い" }, { id: "4", label: "高い" }, { id: "3", label: "ふつう" }, { id: "2", label: "あまりない" },
  ] },
  { id: "selfWhy", label: "いるモンで楽しみたいこと（いくつでも）", multi: true, when: { q: "who", in: ["self"] }, options: [
    { id: "curious", label: "おもしろそう・好奇心" }, { id: "photo", label: "写真さんぽ・身のまわりの発見" }, { id: "collect", label: "キャラやグッズを集める" },
    { id: "friends", label: "友だち・家族とあそぶ" }, { id: "create", label: "仕事や創作のヒント" }, { id: "relax", label: "気分転換・いやし" },
  ] },
];

export const visible = (q: Question, a: Answers) => !q.when || (a[q.when.q] || []).some((x) => q.when!.in.includes(x));

export type Answers = Record<string, string[]>;

// Keeps only known question/option ids; single-choice questions keep one answer.
export function cleanAnswers(raw: unknown): Answers {
  const out: Answers = {};
  if (!raw || typeof raw !== "object") return out;
  for (const q of SURVEY) {
    if (!visible(q, out)) continue; // drop answers to questions that don't apply
    const v = (raw as Record<string, unknown>)[q.id];
    const list = (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && q.options.some((o) => o.id === x));
    const uniq = [...new Set(list)].slice(0, q.multi ? q.options.length : 1);
    if (uniq.length) out[q.id] = uniq;
  }
  return out;
}
