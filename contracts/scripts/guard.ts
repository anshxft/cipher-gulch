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

/** A short error with no addresses in it: an RPC URL can carry the provider's API key. */
export function publicError(e: unknown): string {
  const err = e as { shortMessage?: unknown; message?: unknown } | null | undefined;
  const text = typeof err?.shortMessage === "string" ? err.shortMessage : String(err?.message ?? e);
  return text.replace(/\b(?:https?|wss?):\/\/[^\s"'`,)}\]]+/gi, "[url]").slice(0, MAX_ERROR_CHARS);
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
