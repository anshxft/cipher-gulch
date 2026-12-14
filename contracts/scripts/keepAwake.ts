/**
 * Render's free plan puts a web service to sleep after about 15 minutes without a request, and waking it takes
 * minutes. The server therefore asks for its own public health page: that request arrives from outside, through
 * Render's router, like any visitor's. A scheduled GitHub job (.github/workflows/keep-warm.yml) wakes it if it
 * ever does stop.
 */
import https from "node:https";

export const KEEP_AWAKE_EVERY_MS = 5 * 60 * 1000;
const PING_TIMEOUT_MS = 30_000;

/** The last request to itself: when, and the HTTP status (0 when there was no answer). */
export interface SelfPing {
  at: number;
  status: number;
}

function getStatus(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.setTimeout(PING_TIMEOUT_MS, () => request.destroy(new Error("timed out")));
    request.on("error", reject);
  });
}

/** Does nothing without `publicUrl` (Render sets RENDER_EXTERNAL_URL; a local run has none). */
export function keepAwake(
  publicUrl: string | undefined,
  ping: (url: string) => Promise<number> = getStatus,
  every: (beat: () => unknown, ms: number) => unknown = setInterval,
): { last: () => SelfPing | null } {
  let last: SelfPing | null = null;
  if (publicUrl) {
    every(async () => {
      try {
        last = { at: Date.now(), status: await ping(`${publicUrl}/health`) };
      } catch (error) {
        last = { at: Date.now(), status: 0 };
        console.warn(`keep-awake ping failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }, KEEP_AWAKE_EVERY_MS);
  }
  return { last: () => last };
}
