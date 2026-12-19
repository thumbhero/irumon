// Merging this phone's data with the account's saved data (client side).
import type { Friend } from "@/lib/cards";

type MineLike = { id: string; toy: string; at: string; xp?: number; card?: unknown };

export function mergeMine<T extends MineLike>(local: T[], remote: T[]): T[] {
  const byId = new Map<string, T>();
  for (const m of [...remote, ...local]) {
    const old = byId.get(m.id);
    if (!old) { byId.set(m.id, m); continue; }
    byId.set(m.id, {
      ...old, ...m,
      toy: old.toy.startsWith("http") ? old.toy : m.toy,          // keep the uploaded copy
      xp: Math.max(old.xp || 0, m.xp || 0),
      card: m.card || old.card,
    });
  }
  return [...byId.values()].sort((a, b) => (b.at || "").localeCompare(a.at || "")).slice(0, 60);
}

export function mergeFriends(local: Friend[], remote: Friend[]): Friend[] {
  const byId = new Map<string, Friend>();
  for (const f of [...remote, ...local]) if (!byId.has(f.id)) byId.set(f.id, f);
  return [...byId.values()].sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || "")).slice(0, 100);
}
