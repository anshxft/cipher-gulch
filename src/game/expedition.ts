import { useSyncExternalStore } from 'react'

export const councilAddress = (import.meta.env.VITE_COUNCIL_ADDRESS as string | undefined)?.trim()
export type Expedition = { id: string; owner: string; goal: number; east: boolean; mask: number }
let current: Expedition | null = null
const listeners = new Set<() => void>()
export const expedition = () => current
let detach: (() => void) | undefined
export function setExpedition(next: Expedition | null) {
  if (!current && next && typeof window !== 'undefined') detach = guardExpedition()
  if (!next) {
    detach?.()
    detach = undefined
  }
  current = next
  listeners.forEach((fn) => fn())
}
export function useExpedition() {
  return useSyncExternalStore((fn) => {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, expedition)
}

export function districts(mask: number) {
  return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1)
}

// Leave a neutral corridor at the axes. The first stop follows the squad route.
export function visit(x: number, z: number) {
  if (!current || Math.abs(x) < 8 || Math.abs(z) < 8) return
  if (!current.mask && x > 0 !== current.east) return
  const bit = 1 << ((x > 0 ? 1 : 0) + (z > 0 ? 2 : 0))
  if (!(current.mask & bit)) setExpedition({ ...current, mask: current.mask | bit })
}

// Never leave a decrypted mission visible across wallet account changes.
function guardExpedition() {
  type Events = {
    on?: (name: string, callback: () => void) => void
    removeListener?: (name: string, callback: () => void) => void
  }
  const provider = (window as Window & { ethereum?: Events }).ethereum
  const clear = () => setExpedition(null)
  provider?.on?.('accountsChanged', clear)
  provider?.on?.('chainChanged', clear)
  return () => {
    provider?.removeListener?.('accountsChanged', clear)
    provider?.removeListener?.('chainChanged', clear)
  }
}
