/**
 * When a match's targets may be opened. A solo match opens them as soon as it is asked. A friends room's match waits
 * until every player has sent their result, because the contract drops a kill map that arrives after the reveal; a
 * friend who has gone only holds it up for `waitMs`.
 */
type Job = { status: "pending" | "done" | "error"; [k: string]: unknown };

export type EndGateDeps = {
  jobs: Map<string, Job>;
  /** nothing left to wait for (always true for a solo match) */
  ready: (matchId: number) => boolean;
  run: (matchId: number, job: Job) => void;
  waitMs: number;
};

/** Returns the one end job of a match, starting it now or later. Safe to call again and again. */
export function createEndGate({ jobs, ready, run, waitMs }: EndGateDeps) {
  const waiting = new Map<number, ReturnType<typeof setTimeout>>();
  const go = (matchId: number, job: Job) => {
    clearTimeout(waiting.get(matchId));
    waiting.delete(matchId);
    run(matchId, job);
  };
  return (matchId: number): Job => {
    const existing = jobs.get(String(matchId));
    if (existing && !waiting.has(matchId)) return existing;
    const job: Job = existing ?? { status: "pending" };
    jobs.set(String(matchId), job);
    if (ready(matchId)) go(matchId, job);
    else if (!waiting.has(matchId)) waiting.set(matchId, setTimeout(() => go(matchId, job), waitMs));
    return job;
  };
}
