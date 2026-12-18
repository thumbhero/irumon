// Tiny optional store for the demand survey.
// Uses an Upstash Redis REST endpoint if one is configured (e.g. added from Vercel's
// Storage / Marketplace tab, which injects these env vars automatically).
// Without it, entries are only written to the server log.

function cfg() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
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
