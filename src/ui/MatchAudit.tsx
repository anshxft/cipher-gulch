import { councilAddress } from '../game/expedition'
import { MAPS } from '../map/theme'
import type { inspectCouncil } from '../chain/council'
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
      <p className="my-2">Check the encrypted draw and its reveal directly on Sepolia.</p>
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
      {!matchId && councilAddress && <CouncilRecord address={councilAddress} />}
    </details>
  )
}

function CouncilRecord({ address }: { address: string }) {
  const [id, setId] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [record, setRecord] = useState<Awaited<ReturnType<typeof inspectCouncil>>>()
  async function check() {
    setBusy(true)
    setRecord(undefined)
    setStatus('Reading Sepolia…')
    try {
      const { inspectCouncil, demoCouncil } = await import('../chain/council')
      const selected = id.trim() || demoCouncil
      setId(selected)
      setRecord(await inspectCouncil(selected))
      setStatus('')
    } catch (e) {
      setStatus(
        e instanceof Error && /^(Unknown squad|Paste a complete)/.test(e.message)
          ? e.message
          : 'Council read failed. Retry to verify.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-3 border-t border-white/15 pt-3">
      <a className="underline" href={addressUrl(address)} target="_blank" rel="noreferrer">
        Winter Council contract ↗
      </a>
      <p>Inspect a public squad result without a wallet. Leave blank for a completed three-player example.</p>
      <input
        className="my-2 w-full rounded bg-black/60 p-2 font-mono text-xs"
        aria-label="Public squad ID"
        placeholder="Optional squad ID"
        disabled={busy}
        value={id}
        onChange={(e) => {
          setId(e.target.value)
          setRecord(undefined)
          setStatus('')
        }}
      />
      <button className="btn-quiet p-2" disabled={busy} onClick={() => void check()}>
        {id.trim() ? 'Check squad' : 'Check example squad'}
      </button>
      <div role="status" className="mt-2">
        {status}
        {record && (
          <>
            <div>
              Votes {record.votes}/{record.size} · Reports {record.reports}/{record.size}
            </div>
            <b>
              {record.winner
                ? MAPS[record.winner.map].name + (record.winner.east ? ' · East first' : ' · West first')
                : 'Decision pending'}
            </b>
            <div>
              {record.completed === null
                ? 'Group total pending'
                : record.completed + ' of ' + record.size + ' goals met · self-reported progress'}
            </div>
            <p>Individual votes and private goals stay encrypted.</p>
          </>
        )}
      </div>
    </div>
  )
}
