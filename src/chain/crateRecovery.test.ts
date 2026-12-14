import { afterEach, expect, it, vi } from 'vitest'
import { beginChainMatch, getChain, initChain, openCrate } from './chainStore'
import { spillCrate } from '../game/crateLoot'

vi.mock('../game/crateLoot', () => ({ spillCrate: vi.fn() }))
vi.mock('./fheDecrypt', () => ({ preloadFhe: vi.fn(), decryptMine: async () => [21n, 2n] }))
vi.mock('./identity', () => ({
  guestPlayer: () => ({ address: '0x' + '1'.repeat(40), signer: { signMessage: async () => 'signed' } }),
}))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function setup(read: () => unknown) {
  vi.useFakeTimers()
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/health')) return Response.json({ ok: true, arena: '0x' + '2'.repeat(40), coin: 'coin' })
    if (url.endsWith('/match/start')) return Response.json({ matchId: '116', tx: 'start' })
    if (url.endsWith('/arena/crate')) throw new TypeError('response lost')
    if (url.endsWith('/116/2')) return Response.json(read())
    throw new Error(url)
  })
  vi.stubGlobal('fetch', request)
  await initChain(4, 1)
  beginChainMatch()
  return request
}

it('recovers a lost response and transient read failure without a second draw', async () => {
  let reads = 0
  const request = await setup(() => {
    if (++reads === 1) throw new TypeError('disconnected')
    return { status: 'done', tx: 'original', rollHandle: 'a', coinsHandle: 'b' }
  })
  const opening = openCrate(2)
  await vi.advanceTimersByTimeAsync(3000)
  await opening
  expect(getChain().crates[2]).toMatchObject({ verified: true, sealed: true, openTx: 'original' })
  expect(request.mock.calls.filter(([url]) => url.endsWith('/arena/crate'))).toHaveLength(1)
  expect(spillCrate).toHaveBeenCalledTimes(1)
})

it('leaves an unconfirmed online crate closed without local loot', async () => {
  await setup(() => ({ status: 'unknown' }))
  const opening = openCrate(2)
  await vi.advanceTimersByTimeAsync(5000)
  await opening
  expect(getChain().crates[2]).toMatchObject({ status: 'closed', verified: false })
  expect(spillCrate).not.toHaveBeenCalled()
})
