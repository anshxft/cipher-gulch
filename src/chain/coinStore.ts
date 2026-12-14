/**
 * The last GULCH balance this browser decrypted, kept so the top bar can show the total. It is tied to the
 * ciphertext it came from: once the balance on chain changes, the number is hidden until it is decrypted again.
 */
export type SavedCoins = { handle: string; value: number }

const KEY = 'dust-coins-v1'
const listeners = new Set<() => void>()

/** DustCoin returns an all-zero handle for someone who never earned anything. */
export const isEmptyHandle = (handle: string) => /^0x0+$/.test(handle)

export const visibleCoins = (saved: SavedCoins | null, handle: string): number | null => (saved && saved.handle === handle ? saved.value : null)

export function savedCoins(): SavedCoins | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SavedCoins> | null
    return raw && typeof raw.handle === 'string' && typeof raw.value === 'number' ? { handle: raw.handle, value: raw.value } : null
  } catch {
    return null
  }
}

export function keepCoins(next: SavedCoins | null): void {
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // private mode: the top bar just stays locked
  }
  listeners.forEach((l) => l())
}

export function onCoinsChange(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
