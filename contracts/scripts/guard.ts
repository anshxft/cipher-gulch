/** Request guards for the chain server: who may POST, how often, and what an error may say. */

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const MAX_ERROR_CHARS = 300;
const MAX_TRACKED_CALLERS = 10_000;

/**
 * True for a POST sent by another website. A browser always says which page sent it, so without this any site could
 * make its visitors' browsers start matches and spend the sponsor's gas. Scripts send no Origin: the rate limits and
 * signatures are what stop those.
 */
export function originRefused(method: string | undefined, origin: string | undefined, allowed: ReadonlySet<string>): boolean {
  return method === "POST" && origin !== undefined && !allowed.has(origin);
}

/**
 * True for a GET that costs RPC calls. The other GETs only read a job from memory and are polled every few seconds
 * while the player waits, so limiting them would break a match for players who share one address.
 */
export function readsChain(path: string): boolean {
  return /^\/(vault\/0x[^/]*|arena\/(player\/[^/]+|leaderboard)|market\/player\/[^/]+)\/?$/.test(path.split("?")[0]);
}

/** A short error with no addresses in it: an RPC URL can carry the provider's API key. */
export function publicError(e: unknown): string {
  const err = e as { shortMessage?: unknown; message?: unknown; revert?: { name?: string } | null } | null | undefined;
  const full = String(err?.message ?? e);
  // the game reads these two, and ethers can bury both below its short message
  if (/insufficient funds/i.test(full)) return "insufficient funds in the sponsor wallet";
  const short = typeof err?.shortMessage === "string" ? err.shortMessage : full;
  const text = err?.revert?.name ? `${err.revert.name}: ${short}` : short;
  return text.replace(/\b(?:https?|wss?):\/\/[^\s"'`,)}\]]+/gi, "[url]").slice(0, MAX_ERROR_CHARS);
}

/**
 * A Map that forgets its oldest entry past `max`. The server keeps one entry per job and runs for days, so an
 * unbounded one only ever grows; a job is polled for a few minutes, long before it can be the oldest of thousands.
 */
export function createBoundedMap<K, V>(max: number): Map<K, V> {
  return new (class extends Map<K, V> {
    set(key: K, value: V): this {
      super.set(key, value);
      if (this.size > max) this.delete(this.keys().next().value as K);
      return this;
    }
  })();
}

/** One budget shared by every caller, so many addresses together still cannot empty the gas wallet in an hour. */
export function createHourCap(max: number, now: () => number = Date.now): () => boolean {
  let used: number[] = [];
  return () => {
    used = used.filter((t) => now() - t < HOUR_MS);
    if (used.length >= max) return false;
    used = [...used, now()];
    return true;
  };
}

/** Sliding one-minute limit per caller; returns true when the caller is over it. In memory, for one instance. */
export function createRateLimit(max: number, now: () => number = Date.now): (caller: string) => boolean {
  const hits = new Map<string, number[]>();
  return (caller) => {
    const recent = [...(hits.get(caller) ?? []).filter((t) => now() - t < MINUTE_MS), now()];
    if (hits.size > MAX_TRACKED_CALLERS) hits.clear();
    hits.set(caller, recent.slice(-(max + 1)));
    return recent.length > max;
  };
}
