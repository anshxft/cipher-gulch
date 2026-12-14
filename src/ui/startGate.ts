import type { ChainState } from '../chain/chainStore'

/**
 * The lobby's Start button. A match begun while the server is still being reached is never recorded on-chain,
 * so Start waits for an answer, but not for ever: after a long silence, or once the server has failed,
 * practice stays available.
 */
export function startGate({ worldReady, loadName, mode, slow }: { worldReady: boolean; loadName: string | null; mode: ChainState['mode']; slow?: boolean }): { disabled: boolean; label: string } {
  if (!worldReady) return { disabled: true, label: 'Loading' }
  if (loadName) return { disabled: false, label: `Load ${loadName}` }
  if (mode === 'checking' && !slow) return { disabled: true, label: 'Connecting to chain…' }
  return { disabled: false, label: mode === 'online' ? 'Start match' : 'Start practice' }
}
