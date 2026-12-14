/**
 * The public Sepolia RPC is several machines behind one address. One that is a block or two behind rejects a call
 * about something that was just written ("execution reverted"), so the same request works a moment later.
 */
export const SEND_DELAYS_MS = [2000, 4000, 6000, 8000];
export const SIGNATURE_DELAYS_MS = [1500, 3000];
/** A transaction that has not come back by now is left behind, so it cannot hold up everyone queued after it. */
export const SEND_DEADLINE_MS = 150_000;

const LAGGING = /execution reverted|header not found|unknown block|could not coalesce/i;
const TRANSIENT = /nonce (too low|has already been used)|replacement (fee too low|transaction underpriced)|timeout|ETIMEDOUT|ECONNRESET|socket hang up|network|429|503|502|rate limit/i;

const sleepFor = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** True for errors worth sending again. A mined transaction that failed carries a receipt and is never repeated. */
export function isRetryableSend(error: unknown): boolean {
  const e = error as { message?: string; receipt?: unknown } | undefined;
  if (e?.receipt) return false;
  const message = String(e?.message ?? error);
  return TRANSIENT.test(message) || LAGGING.test(message);
}

export async function withRetry<T>(
  work: () => Promise<T>,
  retryable: (error: unknown) => boolean,
  delays: readonly number[],
  sleep: (ms: number) => Promise<void> = sleepFor,
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await work();
    } catch (error) {
      if (i >= delays.length || !retryable(error)) throw error;
      await sleep(delays[i]);
    }
  }
}

export function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("gave up waiting for the chain")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
