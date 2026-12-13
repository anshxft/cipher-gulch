import { useSyncExternalStore } from 'react'

// File totals grow as GLTFs discover embedded images. Reserve the final
// portion for work that the Three loading manager cannot observe.
export function assetPercent(previous: number, loaded: number, total: number) {
  const remaining = Math.max(0, total - loaded)
  return Math.max(previous, 5 + Math.floor(70 * loaded / (loaded + remaining + 12)))
}

const stages = {
  assets: 0,
  'Compiling shaders': 76,
  'Preparing lighting': 82,
  'Preparing terrain detail': 88,
  'Uploading to GPU': 94,
  'Finishing scene': 98,
} as const
let stage: keyof typeof stages = 'assets'
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export function reportStage(next: keyof typeof stages) {
  if (stages[next] <= stages[stage]) return
  stage = next
  listeners.forEach(fn => fn())
}
export function useLoadingStage() {
  const label = useSyncExternalStore(subscribe, () => stage)
  return { label, percent: stages[label] }
}
