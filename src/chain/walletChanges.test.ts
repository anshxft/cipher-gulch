import { afterEach, describe, expect, it, vi } from 'vitest'
import { vaultError } from '../ui/vaultError'
import { connectWallet, onWalletChange } from './identity'

/** A browser wallet on `chain`, with the two events the game listens to. */
function fakeWallet(chain: string, kind: 'wallet' | 'guest' = 'wallet') {
  const listeners = new Map<string, (...args: unknown[]) => void>()
  const ethereum = {
    request: vi.fn(async ({ method }: { method: string }) => {
      if (method === 'wallet_switchEthereumChain') throw new Error('User rejected the request.')
      if (method === 'eth_chainId') return chain
      return method === 'eth_accounts' || method === 'eth_requestAccounts' ? ['0x1111111111111111111111111111111111111111'] : []
    }),
    on: (event: string, fn: (...args: unknown[]) => void) => void listeners.set(event, fn),
    removeListener: (event: string) => void listeners.delete(event),
  }
  vi.stubGlobal('window', { ethereum, localStorage: { getItem: () => kind, setItem: () => {} } })
  return { emit: (event: string) => listeners.get(event)?.(['0xabc']), listening: () => listeners.size }
}

afterEach(() => vi.unstubAllGlobals())

describe('browser wallet', () => {
  it('will not connect on another network, and says what to do', async () => {
    fakeWallet('0x1')
    const failure = await connectWallet().catch((e: unknown) => e)
    expect(vaultError(failure)).toBe('Switch your wallet to the Sepolia test network, then try again.')
  })

  it('keeps a remembered wallet on another network, instead of quietly turning it into a guest', async () => {
    fakeWallet('0x1')
    await expect(connectWallet(false)).resolves.toMatchObject({ kind: 'wallet' })
  })

  it('tells the game when the player changes account in the wallet, until it stops listening', () => {
    const wallet = fakeWallet('0xaa36a7')
    const changed = vi.fn()
    const stop = onWalletChange(changed)
    wallet.emit('accountsChanged')
    expect(changed).toHaveBeenCalledTimes(1)
    stop()
    expect(wallet.listening()).toBe(0)
  })

  it('ignores the wallet while the player is playing as a guest', () => {
    const wallet = fakeWallet('0xaa36a7', 'guest')
    const changed = vi.fn()
    onWalletChange(changed)
    wallet.emit('accountsChanged')
    expect(changed).not.toHaveBeenCalled()
  })

  it('keeps other wallet failures short and plain', () => {
    expect(vaultError(new Error('network changed: 11155111 => 1'))).toBe('Switch your wallet to the Sepolia test network, then try again.')
    expect(vaultError({ message: 'Request of type wallet_requestPermissions already pending', code: -32002 })).toBe('Your wallet already has a request open. Open the wallet to answer it.')
    expect(vaultError(new Error('fetch failed'))).toBe('The chain server or Zama relayer did not answer. Try again in a moment.')
    expect(vaultError(new Error('user rejected action'))).toBe('The request was cancelled.')
    // what ethers really sends when a permit is refused: the signed payload, chain id and all, is in the message
    const refused = 'user rejected action (action="signTypedData", reason="rejected", info={ "payload": { "method": "eth_signTypedData_v4", "params": [ "{\\"domain\\":{\\"chainId\\":\\"11155111\\"}}" ] } }, code=ACTION_REJECTED)'
    expect(vaultError(new Error(refused))).toBe('The request was cancelled.')
  })
})
