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

// Some Redis integrations only add a plain connection string (REDIS_URL / KV_URL) instead of a REST URL.
function tcpUrl(): string | undefined {
  const u = findEnv(["REDIS_URL", "KV_URL"]);
  return u && /^rediss?:\/\//.test(u) ? u : undefined;
}

export const hasStore = () => cfg() !== null || !!tcpUrl();

type TcpClient = { sendCommand: (args: string[]) => Promise<unknown>; isOpen: boolean };
let tcp: Promise<TcpClient> | null = null;

async function tcpClient(): Promise<TcpClient> {
  if (!tcp) {
    tcp = (async () => {
      const { createClient } = await import("redis");
      const c = createClient({ url: tcpUrl(), socket: { connectTimeout: 5000, reconnectStrategy: (n: number) => (n > 2 ? false : 200) } });
      c.on("error", (e: unknown) => console.error("redis", e));
      await c.connect();
      return c as unknown as TcpClient;
    })().catch((e) => {
      tcp = null;
      throw e;
    });
  }
  const c = await tcp;
  if (!c.isOpen) {
    tcp = null;
    return tcpClient();
  }
  return c;
}

async function redis(commands: (string | number)[][]): Promise<unknown[]> {
  const c = cfg();
  if (c) {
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
  if (!tcpUrl()) return [];
  const client = await tcpClient();
  // Sent in the same tick, so node-redis pipelines them in order on one connection.
  return Promise.all(commands.map((cmd) => client.sendCommand(cmd.map(String))));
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
  // REST returns a flat [field, value, ...] list; the TCP client may return an object or Map.
  const totals: Record<string, number> = {};
  if (Array.isArray(counts)) for (let i = 0; i < counts.length; i += 2) totals[String(counts[i])] = Number(counts[i + 1]);
  else if (counts instanceof Map) for (const [k, v] of counts) totals[String(k)] = Number(v);
  else if (counts && typeof counts === "object") for (const [k, v] of Object.entries(counts)) totals[k] = Number(v);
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
  warnings?: string[]; // risk types inside the published crop (not pixelated), for the reviewer
  blurred?: string[];  // pixelated automatically before upload
  excluded?: string[]; // seen in the photo but cut away by the crop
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

// ---------- example lifestyle photos for the goods section ----------

const SCENES_KEY = "irumon:scenes";

export async function getScenes(): Promise<Record<string, string>> {
  if (!hasStore()) return {};
  const [v] = await redis([["HGETALL", SCENES_KEY]]);
  const out: Record<string, string> = {};
  if (Array.isArray(v)) for (let i = 0; i < v.length; i += 2) out[String(v[i])] = String(v[i + 1]);
  else if (v instanceof Map) for (const [k, x] of v) out[String(k)] = String(x);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) out[k] = String(x);
  return out;
}

export async function setScene(id: string, url: string) {
  await redis([["HSET", SCENES_KEY, id, url]]);
}

// ---------- character cards (shared by QR; never listed publicly) ----------

export type Card = {
  id: string;
  name: string;
  object: string;
  catchphrase: string;
  finish: string;
  toyUrl: string;
  createdAt: string;
};

const CARD = (id: string) => `irumon:card:${id}`;

export async function addCard(c: Card) {
  await redis([["SET", CARD(c.id), JSON.stringify(c)]]);
}

export async function getCard(id: string): Promise<Card | null> {
  const [v] = (await redis([["GET", CARD(id)]])) as [string | null];
  return v ? JSON.parse(v) : null;
}

// ---------- accounts (parent signs in with LINE; only LINE's internal id is kept) ----------

export type UserData = { mine: unknown[]; friends: unknown[]; updatedAt: string };

const LINEMAP = (sub: string) => `irumon:line:${sub}`;
const USER = (uid: string) => `irumon:user:${uid}`;

// Find or create the account for a LINE user id. Returns our own user id.
export async function userForLine(sub: string): Promise<string> {
  const [found] = (await redis([["GET", LINEMAP(sub)]])) as [string | null];
  if (found) return found;
  const uid = crypto.randomUUID();
  const [ok] = (await redis([["SET", LINEMAP(sub), uid, "NX"]])) as [unknown];
  if (!ok) return ((await redis([["GET", LINEMAP(sub)]])) as [string])[0]; // lost a race
  await redis([["SET", USER(uid), JSON.stringify({ mine: [], friends: [], updatedAt: new Date().toISOString(), line: sub })]]);
  return uid;
}

export async function getUserData(uid: string): Promise<(UserData & { line?: string }) | null> {
  const [v] = (await redis([["GET", USER(uid)]])) as [string | null];
  return v ? JSON.parse(v) : null;
}

export async function setUserData(uid: string, d: UserData & { line?: string }) {
  await redis([["SET", USER(uid), JSON.stringify(d)]]);
}

export async function deleteUser(uid: string) {
  const d = await getUserData(uid);
  await redis([["DEL", USER(uid)], ...(d?.line ? [["DEL", LINEMAP(d.line)]] : [])]);
}

// Daily generation count per account. Returns the count after this use.
export async function useQuota(uid: string): Promise<number> {
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // Japan date
  const key = `irumon:quota:${uid}:${day}`;
  const [n] = (await redis([["INCR", key], ["EXPIRE", key, 172800]])) as [number];
  return Number(n);
}

export async function quotaToday(uid: string): Promise<number> {
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const [n] = (await redis([["GET", `irumon:quota:${uid}:${day}`]])) as [string | null];
  return Number(n || 0);
}

export async function removeCard(id: string) {
  await redis([["DEL", CARD(id)]]);
}

// ---------- login hand-off for the Home Screen app ----------
// A Home Screen web app has its own cookie jar, separate from the browser sheet where LINE
// login happens. The app makes a random request id (rid); after LINE login the server parks
// the account under that rid and the app claims it with its own request.

export async function putOauth(state: string, v: { nonce: string; rid: string }) {
  await redis([["SET", `irumon:oauth:${state}`, JSON.stringify(v), "EX", 600]]);
}

export async function takeOauth(state: string): Promise<{ nonce: string; rid: string } | null> {
  const k = `irumon:oauth:${state}`;
  const [v] = (await redis([["GET", k], ["DEL", k]])) as [string | null];
  return v ? JSON.parse(v) : null;
}

export async function putHandoff(rid: string, uid: string) {
  await redis([["SET", `irumon:handoff:${rid}`, uid, "EX", 300]]);
}

export async function takeHandoff(rid: string): Promise<string | null> {
  const k = `irumon:handoff:${rid}`;
  const [v] = (await redis([["GET", k], ["DEL", k]])) as [string | null];
  return v || null;
}

// ---------- parent survey (anonymous; one answer per account or per phone) ----------

const SURVEY_KEY = "irumon:survey";

export async function saveSurvey(who: string, answers: Record<string, string[]>) {
  await redis([["HSET", SURVEY_KEY, who, JSON.stringify({ answers, at: new Date().toISOString() })]]);
}

export async function readSurvey(): Promise<{ answers: Record<string, string[]>; at: string }[]> {
  const [v] = await redis([["HGETALL", SURVEY_KEY]]);
  const vals: string[] = [];
  if (Array.isArray(v)) for (let i = 1; i < v.length; i += 2) vals.push(String(v[i]));
  else if (v instanceof Map) for (const x of v.values()) vals.push(String(x));
  else if (v && typeof v === "object") for (const x of Object.values(v)) vals.push(String(x));
  return vals.map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
}

export async function clearSurvey() {
  await redis([["DEL", SURVEY_KEY]]);
}
