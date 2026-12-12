import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, matchToken } from './api'

describe('match token', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the token from the start of a match with everything done on that match', async () => {
    const bodies: Record<string, unknown>[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.body) bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>)
      const body = url.endsWith('/match/start') ? { matchId: '7', tx: '0x1', token: 's3cret' } : { status: 'pending' }
      return { ok: true, status: 200, json: async () => body }
    })

    await api.startMatch(12, 4, 3)
    await api.openCrate('7', 0)
    await api.endMatch('7')

    expect(matchToken('7')).toBe('s3cret')
    expect(bodies.slice(1).map((b) => b.token)).toEqual(['s3cret', 's3cret'])
  })
})
