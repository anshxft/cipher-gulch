import { useEffect, useState, useSyncExternalStore } from 'react'
import { arenaPlayer, decryptCoins } from '../chain/arena'
import { isEmptyHandle, keepCoins, onCoinsChange, savedCoins, visibleCoins } from '../chain/coinStore'
import { guestPlayer } from '../chain/identity'

/**
 * The GULCH total in the top bar. The balance is encrypted on-chain, so the number appears only after this browser
 * decrypts it: a click does that with the guest key. Hidden while the chain server cannot be read.
 */
export function GulchTotal() {
  const [guest] = useState(guestPlayer)
  const [handle, setHandle] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const value = useSyncExternalStore(onCoinsChange, () => (handle === null ? null : visibleCoins(savedCoins(), handle)))

  useEffect(() => {
    let live = true
    const load = () =>
      void arenaPlayer(guest.address).then(
        (p) => live && setHandle(p.balanceHandle),
        () => {}, // no server: the total simply is not shown
      )
    load()
    const stop = onCoinsChange(load)
    return () => {
      live = false
      stop()
    }
  }, [guest])

  if (handle === null) return null
  const shown = isEmptyHandle(handle) ? 0 : value

  const reveal = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const fresh = await arenaPlayer(guest.address)
      keepCoins({ handle: fresh.balanceHandle, value: await decryptCoins(guest, fresh.balanceHandle) })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void reveal()}
      disabled={busy || shown !== null}
      title={shown === null ? 'Your GULCH balance is encrypted. Click to decrypt it here.' : 'Your GULCH balance'}
      className="absolute right-40 top-[calc(var(--sat)+0.8rem)] z-20 whitespace-nowrap rounded border border-accent/50 bg-black/60 px-2 py-0.5 text-sm font-bold tabular-nums text-accent enabled:cursor-pointer enabled:hover:bg-accent/15 max-sm:bottom-[calc(var(--sab)+0.5rem)] max-sm:right-2 max-sm:top-auto"
      aria-live="polite"
    >
      {busy ? 'Decrypting…' : shown !== null ? `${shown} GULCH` : failed ? 'GULCH · retry' : 'GULCH · show'}
    </button>
  )
}
