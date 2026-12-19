// Tiny optional store for the demand survey.
// Uses an Upstash Redis REST endpoint if one is configured (e.g. added from Vercel's
// Storage / Marketplace tab, which injects these env vars automatically).
// Without it, entries are only written to the server log.

// Finds the REST URL/token even when the integration added a custom prefix
// (e.g. "irumon_KV_REST_API_URL" or "STORAGE_UPSTASH_REDIS_REST_URL").
function findEnv(suffixes: string[]): string | undefined {
  for (const sfx of suffixes) if (process.env[sfx]) return process.env[sfx];
  const key = Object.keys(process.env).find((k) => suffixes.some((sfx) => k.endsWith("_" + sfx)) && process.env[k]);
  return key ? process.env[key] : undefined;
}

function cfg() {
  const url = findEnv(["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]);
  const token = findEnv(["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN"]);
  return url && token && /^https?:\/\//.test(url) ? { url: url.replace(/\/$/, ""), token } : null;
}

// Names only (never values) of env vars that look storage-related, for the owner's diagnostics.
export function storageEnvNames(): string[] {
  return Object.keys(process.env)
    .filter((k) => /KV_|REDIS|UPSTASH|BLOB_/.test(k))
    .sort();
}

export const hasStore = () => cfg() !== null;

async function redis(commands: (string | number)[][]): Promise<unknown[]> {
  const c = cfg();
  if (!c) return [];
  const res = await fetch(`${c.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.token}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`store ${res.status}`);
  const j = (await res.json()) as { result?: unknown; error?: string }[];
  return j.map((r) => r.result);
}

const COUNTS = "irumon:interest";
const LOG = "irumon:interest:log";

export async function recordInterest(entry: { options: string[]; email?: string; object?: string }) {
  const line = JSON.stringify({ ...entry, at: new Date().toISOString() });
  console.log("IRUMON_INTEREST", line);
  if (!hasStore()) return;
  await redis([
    ...entry.options.map((o) => ["HINCRBY", COUNTS, o, 1]),
    ["LPUSH", LOG, line],
    ["LTRIM", LOG, 0, 4999],
  ]);
}

export async function readInterest() {
  const [counts, log] = await redis([
    ["HGETALL", COUNTS],
    ["LRANGE", LOG, 0, 199],
  ]);
  const flat = (counts as string[]) || [];
  const totals: Record<string, number> = {};
  for (let i = 0; i < flat.length; i += 2) totals[flat[i]] = Number(flat[i + 1]);
  return { totals, recent: ((log as string[]) || []).map((l) => JSON.parse(l)) };
}

// ---------- public gallery (submissions → owner approval → shown) ----------

export type Entry = {
  id: string;
  name: string;
  object: string;
  personality: string;
  catchphrase: string;
  finish: string;
  photoUrl: string;
  toyUrl: string;
  createdAt: string;
  status: "pending" | "approved";
};

const K = (id: string) => `irumon:sub:${id}`;
const PENDING = "irumon:gallery:pending";
const APPROVED = "irumon:gallery:approved";

export async function addEntry(e: Entry) {
  await redis([
    ["SET", K(e.id), JSON.stringify(e)],
    ["LPUSH", PENDING, e.id],
  ]);
}

export async function listEntries(status: Entry["status"], limit = 48): Promise<Entry[]> {
  const [ids] = (await redis([["LRANGE", status === "approved" ? APPROVED : PENDING, 0, limit - 1]])) as [string[]];
  if (!ids || ids.length === 0) return [];
  const [vals] = (await redis([["MGET", ...ids.map(K)]])) as [(string | null)[]];
  return (vals || []).filter((v): v is string => !!v).map((v) => JSON.parse(v));
}

export async function getEntry(id: string): Promise<Entry | null> {
  const [v] = (await redis([["GET", K(id)]])) as [string | null];
  return v ? JSON.parse(v) : null;
}

export async function approveEntry(e: Entry) {
  await redis([
    ["LREM", PENDING, 0, e.id],
    ["LREM", APPROVED, 0, e.id],
    ["LPUSH", APPROVED, e.id],
    ["SET", K(e.id), JSON.stringify({ ...e, status: "approved" })],
  ]);
}

export async function removeEntry(id: string) {
  await redis([
    ["LREM", PENDING, 0, id],
    ["LREM", APPROVED, 0, id],
    ["DEL", K(id)],
  ]);
}
