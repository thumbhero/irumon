// Character cards shared by QR code (client side).

export type Card = {
  id: string;
  name: string;
  object: string;
  catchphrase: string;
  finish: string;
  toyUrl: string;
  createdAt: string;
};

export type Friend = Card & { addedAt: string };

export const cardLink = (id: string) => `${location.origin}/c/${id}`;

// Accepts a full card link (any host, so printed cards keep working) or a bare id.
export function cardIdFrom(text: string): string | null {
  const t = text.trim();
  const m = t.match(/\/c\/([A-Za-z0-9]{10})(?:[/?#]|$)/) || t.match(/^([A-Za-z0-9]{10})$/);
  return m ? m[1] : null;
}

export async function fetchCard(id: string): Promise<Card> {
  const r = await fetch(`/api/card?id=${encodeURIComponent(id)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "カードが見つかりません");
  return j.card;
}

const FRIENDS = "irumon-friends";

export function readFriends(): Friend[] {
  try { return JSON.parse(localStorage.getItem(FRIENDS) || "[]"); } catch { return []; }
}

// Returns "added" | "already". Keeps the newest 100.
export function addFriend(card: Card): "added" | "already" {
  const list = readFriends();
  if (list.some((f) => f.id === card.id)) return "already";
  const next = [{ ...card, addedAt: new Date().toISOString() }, ...list].slice(0, 100);
  try { localStorage.setItem(FRIENDS, JSON.stringify(next)); } catch {}
  return "added";
}

export function removeFriend(id: string): Friend[] {
  const next = readFriends().filter((f) => f.id !== id);
  try { localStorage.setItem(FRIENDS, JSON.stringify(next)); } catch {}
  return next;
}

export function writeFriends(list: Friend[]) {
  try { localStorage.setItem(FRIENDS, JSON.stringify(list.slice(0, 100))); } catch {}
}
