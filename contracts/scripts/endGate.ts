/**
 * When a match's targets may be opened. A solo match opens them as soon as it is asked. A friends room's match waits
 * until every player has sent their result, because the contract drops a kill map that arrives after the reveal; a
 * friend who has gone only holds it up for `waitMs`.
 */
type Job = { status: "pending" | "done" | "error"; opensAt?: number; [k: string]: unknown };

export type EndGateDeps = {
  jobs: Map<string, Job>;
  /** nothing left to wait for (always true for a solo match) */
  ready: (matchId: number) => boolean;
  run: (matchId: number, job: Job) => void;
  /** how long to wait when something is still missing */
  waitMs: number | ((matchId: number) => number);
};

/** Returns the one end job of a match, starting it now or later. Safe to call again and again. */
export function createEndGate({ jobs, ready, run, waitMs }: EndGateDeps) {
  const waiting = new Map<number, ReturnType<typeof setTimeout>>();
  const go = (matchId: number, job: Job) => {
    clearTimeout(waiting.get(matchId));
    waiting.delete(matchId);
    delete job.opensAt;
    run(matchId, job);
  };
  /** (re)arms the timer and says on the job when it will fire, so the browser knows to keep asking */
  const arm = (matchId: number, job: Job) => {
    const ms = typeof waitMs === "function" ? waitMs(matchId) : waitMs;
    clearTimeout(waiting.get(matchId));
    job.opensAt = Date.now() + ms;
    waiting.set(matchId, setTimeout(() => go(matchId, job), ms));
  };
  const gate = (matchId: number): Job => {
    const existing = jobs.get(String(matchId));
    if (existing && !waiting.has(matchId)) return existing;
    const job: Job = existing ?? { status: "pending" };
    jobs.set(String(matchId), job);
    if (ready(matchId)) go(matchId, job);
    else if (!waiting.has(matchId)) arm(matchId, job);
    return job;
  };
  /** what the wait depended on has changed (the round ended): a match already waiting is timed again */
  const hurry = (matchId: number) => {
    const job = jobs.get(String(matchId));
    if (job && waiting.has(matchId)) arm(matchId, job);
  };
  return Object.assign(gate, { hurry });
}
