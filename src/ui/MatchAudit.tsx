import { useState } from 'react'
import { addressUrl } from '../chain/api'
import { LOOT_ADDRESS, readDraw } from '../chain/matchAudit'

export function MatchAudit({ matchId, expected }: { matchId?: string; expected?: number[] }) {
  const [id, setId] = useState('99')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Awaited<ReturnType<typeof readDraw>>>()
  async function check() {
    setBusy(true)
    setResult(undefined)
    setError('')
    try {
      setResult(await readDraw(matchId ?? id.trim(), expected))
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      setError(
        /^(Mismatch|No complete|Invalid reveal|Enter a positive)/.test(msg)
          ? msg
          : 'Sepolia read failed. No verification yet. Retry.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="my-2 rounded border border-white/20 p-3 text-sm">
      <summary className="cursor-pointer font-bold tracking-wide text-fhe">FHE verification center</summary>
      <p className="my-2">
        Check the encrypted draw and its reveal directly on Sepolia. Gameplay statistics remain player-reported.
      </p>
      <a className="underline" href={addressUrl(LOOT_ADDRESS)} target="_blank" rel="noreferrer">
        DustLoot contract ↗
      </a>
      {!matchId && <p>Example #99 · completed match. Enter another ID to inspect it.</p>}
      <div className="my-2 flex flex-wrap items-center gap-2">
        {matchId ? (
          <span>Match #{matchId}</span>
        ) : (
          <input
            aria-label="Sepolia match number"
            inputMode="numeric"
            value={id}
            placeholder="Match number"
            disabled={busy}
            className="w-36 rounded bg-black/60 p-2"
            onChange={(e) => {
              setId(e.target.value)
              setResult(undefined)
              setError('')
            }}
          />
        )}
        <button className="btn-quiet p-2" disabled={busy} onClick={() => void check()}>
          {busy ? 'Reading…' : 'Check Sepolia'}
        </button>
      </div>
      <div role="status">
        {error ||
          (result && (
            <>
              <b>{result.message}</b>
              <div>Block {result.blockTag}</div>
              {result.handles.map((h, i) => (
                <div key={i} className="break-all py-1">
                  Round {i + 1} · ciphertext <code>{h}</code>
                  {result.targets[i] !== undefined && <b> · slot {result.targets[i] + 1}</b>}
                </div>
              ))}
            </>
          ))}
      </div>
    </details>
  )
}
