import { beforeEach, describe, expect, it, vi } from 'vitest'

const startMatch = vi.fn()
vi.mock('./api', () => ({
  api: {
    health: async () => ({ ok: true, contract: '0xloot', arena: '0xarena', balanceEth: 1 }),
    startMatch: (...args: unknown[]) => startMatch(...args),
  },
  matchToken: () => 'a'.repeat(32),
  setMatchToken: vi.fn(),
}))
vi.mock('./fheDecrypt', () => ({ preloadFhe: vi.fn() }))
vi.mock('./arena', () => ({ openSealedCrate: vi.fn(), settleMatch: vi.fn(), SealedPending: class extends Error {} }))
vi.mock('../game/crateLoot', () => ({ spillCrate: vi.fn() }))

/** A fresh browser tab: the chain store is online and no match has started. */
async function tab() {
  vi.resetModules()
  const store = await import('./chainStore')
  await store.initChain(12, 1)
  return store
}
const flush = () => new Promise((r) => setTimeout(r, 0))

describe('a friends room match on-chain', () => {
  beforeEach(() => {
    startMatch.mockReset()
    startMatch.mockResolvedValue({ matchId: '7', tx: '0x1' })
  })

  it('the host starts one match with a seat for everyone and tells the room', async () => {
    const chain = await tab()
    const announce = vi.fn()
    chain.beginRoomMatch({ you: 'net-1', hosting: true, roster: ['net-1', 'net-2'], announce })
    await flush()
    expect(startMatch).toHaveBeenCalledWith(12, 2, 3, 2)
    expect(announce).toHaveBeenCalledWith({ matchId: '7', token: 'a'.repeat(32), roster: ['net-1', 'net-2'] })
    // your own place in the shared order is 'player', as the match log names you
    expect(chain.getChain()).toMatchObject({ mode: 'online', matchId: '7', roster: ['player', 'net-2'] })
  })

  it('a guest joins the same match, whether it is announced before or after they enter', async () => {
    for (const early of [true, false]) {
      const chain = await tab()
      const match = { matchId: '7', token: 'a'.repeat(32), roster: ['net-1', 'net-2'] }
      if (early) chain.roomAnnounced(match)
      chain.beginRoomMatch({ you: 'net-2', hosting: false, roster: ['net-1', 'net-2'], announce: vi.fn() })
      if (!early) chain.roomAnnounced(match)
      await flush()
      expect(chain.getChain()).toMatchObject({ matchId: '7', roster: ['net-1', 'player'] })
    }
    expect(startMatch).not.toHaveBeenCalled()
  })

  it('a lone host plays practice and says so to the room', async () => {
    const chain = await tab()
    const announce = vi.fn()
    chain.beginRoomMatch({ you: 'net-1', hosting: true, roster: ['net-1'], announce })
    expect(startMatch).not.toHaveBeenCalled()
    expect(announce).toHaveBeenCalledWith({ matchId: '', token: '', roster: [] })
    expect(chain.getChain().mode).toBe('offline')
  })

  it('falls back to practice for everyone when the start fails', async () => {
    startMatch.mockRejectedValue(new Error('match limit reached'))
    const chain = await tab()
    const announce = vi.fn()
    chain.beginRoomMatch({ you: 'net-1', hosting: true, roster: ['net-1', 'net-2'], announce })
    await flush()
    expect(announce).toHaveBeenCalledWith({ matchId: '', token: '', roster: [] })
    expect(chain.getChain().mode).toBe('offline')
  })

  it('keeps a latecomer, who has no seat, on practice', async () => {
    const chain = await tab()
    chain.roomAnnounced({ matchId: '7', token: 'a'.repeat(32), roster: ['net-1', 'net-2'] })
    chain.beginRoomMatch({ you: 'net-3', hosting: false, roster: ['net-1', 'net-2', 'net-3'], announce: vi.fn() })
    await flush()
    expect(chain.getChain()).toMatchObject({ mode: 'offline', offlineReason: 'round started before you joined' })
    expect(chain.getChain().matchId).toBeUndefined()
  })
})
