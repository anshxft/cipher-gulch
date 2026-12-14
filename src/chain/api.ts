/** Thin client for contracts/scripts/server.ts (the operator key never reaches the browser). */

export const CHAIN_API: string = ((import.meta.env.VITE_CHAIN_API as string | undefined) ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
export const EXPLORER = 'https://sepolia.etherscan.io'

export type Health = {
  ok: boolean
  network: string
  contract: string
  operator: string
  balanceEth?: number | null
  chainId?: number
  /** DustArena and its ERC-7984 coin; absent on a server that predates them */
  arena?: string | null
  coin?: string | null
  /** BlackMarket; absent on a server that predates it */
  market?: string | null
}
export type CrateJob = { status: 'pending' | 'done' | 'error' | 'unknown'; roll?: string; tier?: number; openTx?: string; revealTx?: string; error?: string }
export type EndJob = { status: 'pending' | 'done' | 'error' | 'unknown'; players?: number[]; endTx?: string; revealTx?: string; bountyTx?: string; error?: string; /** set while a friends match waits for someone's result */ opensAt?: number }

export async function call<T>(path: string, init?: RequestInit, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${CHAIN_API}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json' },
    })
    const body = (await res.json()) as T & { error?: string }
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
    return body
  } finally {
    clearTimeout(timer)
  }
}

// A lost POST response does not mean the draw failed. Only retry reads of the same job.
export async function crateStatus<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call<T>(path, { cache: 'no-store' })
    } catch (error) {
      if (attempt >= 2) throw error
      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)))
    }
  }
}

export const post = <T>(path: string, body: unknown, timeoutMs?: number) => call<T>(path, { method: 'POST', body: JSON.stringify(body) }, timeoutMs)

/** The secret each match's start returned: the server only takes crate, settle and end requests that carry it. */
const matchTokens = new Map<string, string>()
export const matchToken = (matchId: string): string | undefined => matchTokens.get(matchId)
/** A friends room hands its match's secret to the guests, who did not start it themselves. */
export const setMatchToken = (matchId: string, token: string): void => void matchTokens.set(matchId, token)

export const api = {
  health: () => call<Health>('/health', undefined, 20000),
  /** `seats` is for a friends room: that many players will each sign for the one match. */
  startMatch: async (crates: number, players: number, rounds: number, seats?: number) => {
    const started = await post<{ matchId: string; tx: string; token?: string }>('/match/start', { crates, players, rounds, seats }, 90000)
    if (started.token) matchTokens.set(started.matchId, started.token)
    return started
  },
  openCrate: (matchId: string, index: number) => post<CrateJob>('/crate/open', { matchId: Number(matchId), index, token: matchToken(matchId) }),
  crate: (matchId: string, index: number) => crateStatus<CrateJob>(`/crate/${matchId}/${index}`),
  endMatch: (matchId: string) => post<EndJob>('/match/end', { matchId: Number(matchId), token: matchToken(matchId) }),
  result: (matchId: string) => call<EndJob>(`/match/${matchId}/result`),
}

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`
export const addressUrl = (addr: string) => `${EXPLORER}/address/${addr}`
