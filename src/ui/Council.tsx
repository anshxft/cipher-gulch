import { useState } from 'react'
import { councilAddress, districts, useExpedition, setExpedition } from '../game/expedition'
import type { council, CouncilAction } from '../chain/council'
import { MAP, MAPS } from '../map/theme'
import { addressUrl, txUrl } from '../chain/api'

const storageKey = 'winter-council-' + councilAddress
function remembered() {
  try {
    return sessionStorage.getItem(storageKey) ?? ''
  } catch {
    return ''
  }
}
const button = 'btn-quiet px-3 py-2 text-sm'
const field = 'w-full rounded border border-white/20 bg-black/50 p-2'

export function Council({ result = false }: { result?: boolean }) {
  const active = useExpedition()
  const [key, setKey] = useState(() => active?.id ?? remembered())
  const [invites, setInvites] = useState('')
  const [dust, setDust] = useState(false)
  const [east, setEast] = useState(false)
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof council>>>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [hash, setHash] = useState('')
  if (!councilAddress) return null
  function remember(id: string) {
    if (id !== key) setSnapshot(undefined)
    setKey(id)
    try {
      sessionStorage.setItem(storageKey, id)
    } catch {
      /* ID remains selectable */
    }
  }
  async function run(action: CouncilAction) {
    if (busy) return
    setBusy(true)
    setHash('')
    setMessage('Waiting for Sepolia and your wallet…')
    try {
      const { council } = await import('../chain/council')
      const next = await council(action, key, invites, dust, east, remember, setHash)
      setSnapshot(next)
      setMessage(next ? 'Squad record updated.' : 'Switching maps…')
    } catch (e) {
      const text = e instanceof Error ? e.message : ''
      setSnapshot(undefined)
      setMessage(
        /^(Paste |Invite |This wallet|Open your own|No active|No browser wallet)/.test(text)
          ? text
          : /insufficient funds/i.test(text)
            ? 'This wallet has no Sepolia ETH for gas. Get some from a Sepolia faucet, then retry.'
            : /wrong chain/i.test(text)
              ? 'Switch your wallet to the Sepolia test network, then retry.'
              : 'Request interrupted. Check your wallet and refresh the record before retrying.',
      )
    } finally {
      setBusy(false)
    }
  }
  const s = snapshot?.id === key ? snapshot : undefined
  const mine = active && active.id === key && (!s || active.owner === s.owner)
  return (
    <details open={result || undefined} className="my-2 rounded border border-white/20 p-3 text-sm">
      <summary className="cursor-pointer font-bold text-fhe">Winter Council · private expedition</summary>
      <p className="my-2">
        Separate squad of 3–12. Sepolia wallet and test gas required. Membership is public. Everyone must vote and
        report. Small groups can infer choices from outcomes.
      </p>
      <a className="underline" href={addressUrl(councilAddress)} target="_blank" rel="noreferrer">
        Council contract ↗
      </a>
      <fieldset disabled={busy} className="mt-2 grid min-w-0 gap-2">
        {!result && (
          <details>
            <summary className="cursor-pointer">Create a squad</summary>
            <textarea
              aria-label="Invited wallet addresses"
              placeholder="Other wallet addresses, separated by commas"
              className={field}
              value={invites}
              onChange={(e) => setInvites(e.target.value)}
            />
            <button className={button} onClick={() => void run('create')}>
              Create on Sepolia
            </button>
          </details>
        )}
        <label>
          Squad ID · share with invited players
          <input
            className={field}
            value={key}
            spellCheck={false}
            autoCapitalize="none"
            onFocus={e => e.currentTarget.select()}
            onChange={(e) => {
              setKey(e.target.value)
              setSnapshot(undefined)
              setHash('')
              setMessage('')
            }}
          />
        </label>
        {/^0x[0-9a-f]{64}$/i.test(key) && (
          <button className={button} onClick={async () => {
            try {
              await navigator.clipboard.writeText(key)
              setMessage('Squad ID copied.')
            } catch {
              setMessage('Select the squad ID above and copy it manually.')
            }
          }}>Copy squad ID</button>
        )}
        <button className={button} onClick={() => void run('read')}>
          Connect & refresh
        </button>
        {s && (
          <>
            <p>
              Ballots {s.votes}/{s.size} · Reports {s.reports}/{s.size}
            </p>
            {!s.voted && (
              <>
                <label>
                  Next map
                  <select className={field} value={Number(dust)} onChange={(e) => setDust(e.target.value === '1')}>
                    <option value="0">Silver Creek</option>
                    <option value="1">Dust Gulch</option>
                  </select>
                </label>
                <label>
                  Explore first
                  <select className={field} value={Number(east)} onChange={(e) => setEast(e.target.value === '1')}>
                    <option value="0">West</option>
                    <option value="1">East</option>
                  </select>
                </label>
                <p>Only the winning map and route are revealed. Ties go to Silver Creek and west.</p>
                <button className={button} onClick={() => void run('vote')}>
                  Seal both votes
                </button>
              </>
            )}
            {s.decision && (
              <b>
                {MAPS[s.decision.map].name} · {s.decision.east ? 'East' : 'West'} first
              </b>
            )}
            {s.decision && !s.reported && !mine && !result && (
              <button className={button} onClick={() => void run('mission')}>
                {MAP === s.decision.map ? 'Decrypt private goal' : 'Load chosen map, then reopen Council'}
              </button>
            )}
            {s.total === null && (s.decision ? s.reports === s.size : s.votes === s.size) && (
              <button className={button} onClick={() => void run('publish')}>
                Publish {s.decision ? 'group total' : 'decision'} with proof
              </button>
            )}
            {s.total !== null && (
              <b>
                {s.total} of {s.size} completed their goals
              </b>
            )}
          </>
        )}
        {mine && (
          <>
            <p>
              Private goal · Visit {active.goal} {active.goal === 1 ? 'district' : 'districts'}, {active.east ? 'east' : 'west'} first. Progress{' '}
              {Math.min(districts(active.mask), active.goal)}/{active.goal}. Cross beyond both central streets to visit a district. Reloading
              clears progress.
            </p>
            {result && (
              <button className={button} onClick={() => void run('report')}>
                Seal my final district count
              </button>
            )}
            <button className={button} onClick={() => setExpedition(null)}>
              Clear local goal
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{message}</p>
      {hash && (
        <a href={txUrl(hash)} className="underline" target="_blank" rel="noreferrer">
          View transaction ↗
        </a>
      )}
    </details>
  )
}
