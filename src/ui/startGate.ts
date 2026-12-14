import type { ChainState } from '../chain/chainStore'

/**
 * The lobby's Start button. A match begun while the server is still being reached is never recorded on-chain,
 * so Start waits for an answer. Once the server has really failed to answer, practice stays available.
 */
export function startGate({ worldReady, loadName, mode }: { worldReady: boolean; loadName: string | null; mode: ChainState['mode'] }): { disabled: boolean; label: string } {
  if (!worldReady) return { disabled: true, label: 'Loading' }
  if (loadName) return { disabled: false, label: `Load ${loadName}` }
  if (mode === 'checking') return { disabled: true, label: 'Connecting to chain…' }
  return { disabled: false, label: mode === 'online' ? 'Start match' : 'Start practice' }
}
