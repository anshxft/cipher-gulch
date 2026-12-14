import { Council } from './Council'
import { MatchAudit } from './MatchAudit'
import { Fragment, useRef, type ReactNode } from 'react'
import { useChain } from '../chain/chainStore'
import { startGate } from './startGate'
import { ChainStatus } from './ChainStatus'
import { LobbyMissions, MissionList, MissionSummary } from './Missions'
import { addressUrl } from '../chain/api'
import { setLobby, useLobby } from '../game/boot'
import { BOT_COUNTS, BOT_LEVELS, MODES, type ModeId } from '../game/lobbyConfig'
import { OUTFITS, PRIMARIES, setPref, usePref } from '../game/loadoutPref'
import { useWorldReady } from '../game/worldReady'
import { isIosBrowserTab, isTouchDevice } from '../input/touch'
import { setEditingLayout } from '../input/touchLayout'
import { GUNS, type GunId } from '../weapons/loadout'
import { ChevronIcon } from './icons'
import { loadPickedMap, MAP, MAPS, pickMap, usePickedMap, type MapId } from '../map/theme'
import { sfx } from '../audio/sfx'

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Shift', 'Sprint'],
  ['Alt', 'Walk quietly'],
  ['C or Ctrl', 'Crouch (toggle or hold)'],
  ['Z', 'Lie prone'],
  ['Space', 'Jump, climb through a window'],
  ['Q / E', 'Lean to peek'],
  ['Mouse 1 / 2', 'Shoot / aim'],
  ['R', 'Reload'],
  ['1 to 5, wheel', 'Guns, grenades, knife'],
  ['G', 'Next grenade'],
  ['6 / 7 / 8', 'Medkit, bandage, inhaler'],
  ['F', 'Pick up gun or scope, open crate or door'],
  ['X', 'Drop gun'],
  ['Tab', 'Scoreboard'],
  ['Esc', 'Pause'],
]

// as published in README.md and enforced by DustLoot.sol (roll r uniform in [0, 128))
const CRATE_ODDS: Array<[string, string]> = [
  ['Common', '50%'],
  ['Armor', '25%'],
  ['Rare', '18.75%'],
  ['Legendary', '6.25%'],
]
const CONTRACTS: Array<[string, string]> = [
  ['DustLoot (match crates, bounty)', '0x1ab0c71FcA20A7a12b75e31576Af99A615f7A219'],
  ['DustVault v2 (coins, vault crates)', '0x2E3CE9a96d38E46304E817A4aF5f27960Af12a17'],
  ['DustArena (sealed crates, rewards)', '0x014da3D94f7ea8f0CeA52eb8F4F432D413Cf408F'],
  ['DustCoin (ERC-7984 reward coin)', '0xB677b2847563E5B79dF8025B3712E86aCc5191eC'],
  ['BlackMarket (sealed offers)', '0x2a7Fd86D0b92d3201756E943d5CC3B2387fd7456'],
]

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mb-1 text-base font-semibold uppercase tracking-[0.14em] text-ink/90">{children}</h3>
}

function Segment<T extends string | number>({ label, options, value, onPick }: { label: string; options: readonly T[]; value: T; onPick: (v: T) => void }) {
  return (
    <div>
      <Heading>{label}</Heading>
      <div role="group" aria-label={label} className="flex gap-1 rounded-md bg-black/40 p-1">
        {options.map((o) => (
          <button
            key={String(o)}
            type="button"
            aria-pressed={o === value}
            onClick={() => onPick(o)}
            className={`tap flex-1 rounded px-2 py-1 text-base font-semibold uppercase tracking-wider transition-colors ${o === value ? 'bg-accent text-on-accent' : 'text-ink/80 hover:bg-white/10'}`}
          >
            {String(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The two maps as picture cards. Picking one reloads nothing: the other map loads when the match is started. */
function MapPicker() {
  const picked = usePickedMap()
  return (
    <div>

      <div className="grid grid-cols-2 gap-2">
        {(['snow','sand'] as MapId[]).map((id) => {
          const on = id === picked
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => pickMap(id)}
              className={`group relative aspect-[16/10] short:aspect-[2/1] overflow-hidden rounded-[3px] border-2 text-left transition-colors ${on ? 'border-accent' : 'border-white/10 hover:border-white/50'}`}
            >
              <img src={id === 'snow' ? '/Winter-Lobby.webp' : '/Dust.webp'} alt="" className="absolute inset-0 size-full object-cover" />
              <svg className="map-weather" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                {id === 'snow' ? [0,60,120].map(angle => (
                  <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3" />
                )) : <><circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></>}
              </svg>
              {on && <b className="picked-mark" aria-hidden>✓</b>}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-2 pb-1 pt-5 text-lg font-bold uppercase leading-tight tracking-wide text-white short:text-sm">{MAPS[id].name}</span>

            </button>
          )
        })}
      </div>
    </div>
  )
}

const soloModes: ModeId[] = (Object.keys(MODES) as ModeId[]).filter(id => id !== 'friends')

export function PlayPanel({ onStart, hint }: { onStart: () => void; hint: ReactNode }) {
  // mode, skill and count apply in place (game/boot.ts); only another map needs a load, done once on Start
  const modeDialog = useRef<HTMLDialogElement>(null)
  const lobby = useLobby()
  const picked = usePickedMap()
  const worldReady = useWorldReady()
  const chainMode = useChain((s) => s.mode)
  const slow = useChain((s) => s.slow)
  const start = startGate({ worldReady, loadName: picked !== MAP ? MAPS[picked].name : null, mode: chainMode, slow })
  const step = (direction: number) => {
    const index = (soloModes.indexOf(lobby.mode) + direction + soloModes.length) % soloModes.length
    setLobby({ mode: soloModes[index] })
  }
  return (
    <div className="winter-options">
      <div className="mode-picker">
        <button type="button" className="mode-toggle" aria-haspopup="dialog" onClick={() => {
            const dialog = modeDialog.current
            dialog?.showModal()
            dialog?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
          }}>
          <svg className="mode-seal" aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M50 3 62 29 91 26 75 50 91 74 62 71 50 97 38 71 9 74 25 50 9 26 38 29Z" />
            <circle cx="50" cy="50" r="24"/><circle cx="50" cy="50" r="20" strokeDasharray="2 3"/>
            <path d="m34 57 13-17 8 10 5-6 8 13H34Zm8-4 5-7 3 4" />
          </svg>
          <span className="mode-caption">Match mode <em>Change <ChevronIcon open={false} size={15} /></em></span>
          <strong key={lobby.mode} aria-live="polite">{MODES[lobby.mode].label}</strong>
          <small>{MODES[lobby.mode].blurb}</small>
        </button>
        <div className="mode-index" aria-hidden="true">
          {soloModes.map(id => <i key={id} className={id === lobby.mode ? 'current' : ''} />)}
        </div>
        <div className="mode-arrows">
          {[-1,1].map(dir => <button type="button" key={dir} aria-label={dir < 0 ? 'Previous mode' : 'Next mode'} onClick={() => step(dir)}>
            <ChevronIcon open={false} size={20} className={dir < 0 ? 'rotate-90' : '-rotate-90'} />
          </button>)}
        </div>
      </div>
      <dialog className="mode-list" aria-label="Choose mode" ref={modeDialog} onKeyDown={e => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.mode-row'))
        const index = rows.findIndex(row => row === document.activeElement)
        const up = e.key === 'ArrowUp'
        const start = index < 0 && up ? 0 : index
        const next = (start + (up ? -1 : 1) + rows.length) % rows.length
        rows[e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : next]?.focus()
      }} onClick={e => {
        if (e.target === e.currentTarget) modeDialog.current?.close()
      }}>
        <div>
          <div className="flex items-center justify-between"><h2>Choose mode</h2><button aria-label="Close modes" onClick={()=>modeDialog.current?.close()}>✕</button></div>
          {(Object.keys(MODES) as ModeId[]).map((id,index) => (
            <button className="mode-row" key={id} aria-pressed={lobby.mode===id} onClick={()=>{
              modeDialog.current?.close()
              setLobby({mode:id})
            }}>
              <span>0{index+1}</span><strong>{MODES[id].label}<small>{MODES[id].blurb}</small></strong>
              <span aria-hidden>{id===lobby.mode?'✓':'›'}</span>
            </button>
          ))}
        </div>
      </dialog>
      <div className="eyeline">Location</div>
      <MapPicker />
      <div className="my-3 grid grid-cols-2 gap-3">
        <Segment label="Bots" options={BOT_COUNTS} value={lobby.bots as (typeof BOT_COUNTS)[number]} onPick={(v) => setLobby({ bots: v })} />
        <Segment label="Skill" options={BOT_LEVELS} value={lobby.level} onPick={(v) => setLobby({ level: v })} />
      </div>
      <div>
        <button type="button" onClick={() => { if (loadPickedMap()) return; sfx.play('ui_start'); onStart() }} disabled={start.disabled} className="btn-primary w-full py-3 text-2xl tracking-[0.2em] short:w-auto short:flex-1 short:py-2 short:text-xl">
          {start.label}
        </button>
        {isTouchDevice() && (
          <button type="button" onClick={() => setEditingLayout(true)} className="btn-quiet mt-2 w-full px-3 py-2 text-base short:mt-0 short:w-auto">
            Edit controls
          </button>
        )}
        <button className="friends-link" onClick={() => setLobby({mode:'friends'})}>
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="9" cy="8" r="3.5"/><path d="M2 20v-2a7 5 0 0 1 14 0v2M19 7v6m-3-3h6" />
          </svg>
          With friends
        </button>
        <ChainStatus />
        <details>
          <MissionSummary />
          <div className="rounded-[3px] bg-black/35 px-3 py-1.5">
            <LobbyMissions />
          </div>
          <MissionList />
        </details>
        {hint}
      </div>
      {isIosBrowserTab() && (
        <div className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-ink">
          <b>iPhone full screen:</b> tap <b>Share</b>, then <b>Add to Home Screen</b>, and open Cipher Gulch from the new icon.
        </div>
      )}
    </div>
  )
}

/** One labelled stat: name, a bar filled against the best gun, and the real number. */
function Bar({ label, value, max, unit = '' }: { label: string; value: number; max: number; unit?: string }) {
  return (
    <div className="flex items-center gap-2 text-base text-ink/90">
      <span className="w-20">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
        <div className="h-full rounded bg-accent" style={{ width: `${Math.max(6, (value / max) * 100)}%` }} />
      </div>
      <span className="w-16 text-right font-semibold tabular-nums text-ink">
        {value}
        {unit}
      </span>
    </div>
  )
}

const specOf = (id: string) => GUNS[id as GunId].spec
const damageOf = (id: string) => specOf(id).baseDamage
const MAX = {
  dmg: Math.max(...PRIMARIES.map(damageOf)),
  rpm: Math.max(...PRIMARIES.map((g) => specOf(g).rpm)),
  mag: Math.max(...PRIMARIES.map((g) => specOf(g).magSize)),
}

export function LoadoutPanel() {
  const pref = usePref()
  const spec = specOf(pref.gun)
  return (
    <div className="load-kit">
      <div className="gear-readout" key={pref.gun}>
        <div className="eyeline">Equipped</div>
        <strong>{GUNS[pref.gun as GunId].name}</strong>
        <Bar label="Damage" value={spec.baseDamage} max={MAX.dmg} />
        <Bar label="Rate" value={spec.rpm} max={MAX.rpm} unit="/min" />
        <Bar label="Magazine" value={spec.magSize} max={MAX.mag} />
      </div>
      <Heading>Primary weapon</Heading>
      <div className="gear-options">
        {PRIMARIES.map((g,i)=><button key={g} aria-pressed={pref.gun===g} onClick={()=>setPref({gun:g})}>
          <small>0{i+1}</small>{GUNS[g as GunId].name}
        </button>)}
      </div>
      <p>Match pickups replace your primary. Your other slots stay equipped.</p>
      <Heading>Outfit</Heading>
      <div className="gear-options">
        {OUTFITS.map(o=><button key={o.label} aria-pressed={pref.mask===o.id} onClick={()=>setPref({mask:o.id})}>
          {o.label}
        </button>)}
      </div>
      <p>Selections save automatically on this device.</p>
    </div>
  )
}

/** One collapsible block of the Zama panel (native details: keyboard and screen reader friendly). */
function Fold({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-t border-white/10 py-1.5 first:border-t-0">
      <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-base font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronIcon open={false} size={16} className="text-white/50 transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-1 text-base text-ink/75">{children}</div>
    </details>
  )
}

const FLOW = [
  { icon: 'Seal', title: 'Encrypt', body: 'Game data is encrypted.' },
  { icon: 'Compute', title: 'Compute', body: 'Contracts work on encrypted values.' },
  { icon: 'Key', title: 'Reveal', body: 'An authorized key reveals the result.' },
]

function ZamaFlow() {
  return (
    <ol className="privacy-flow">
      {FLOW.map(s => (
        <li key={s.icon}>
          <img src={`/${s.icon}.webp`} alt="" width={86} height={86} />
          <strong>{s.title}</strong>
          <span>{s.body}</span>
        </li>
      ))}
    </ol>
  )
}

export function ZamaPanel() {
  return (
    <div className="privacy-panel">
      <p className="eyeline">Powered by Zama FHEVM</p>
      <p>This project is not audited, endorsed or operated by Zama. Use at your own risk.</p>
      <ZamaFlow />
      <MatchAudit />
      <Council />
      <h3>What stays private?</h3>
      <p>Other players can’t see your coin balance, peek inside unopened crates or identify the bounty target during a match.</p>
      <div className="privacy-topics">
        <Fold title="Crates">Drawn with Zama's on-chain randomness. Only you can open the result during the match, and anyone can verify it afterwards.</Fold>
        <Fold title="Bounty">One player is marked each round, revealed after the match. Each kill you made on the mark pays 10 to 25 sealed GULCH.</Fold>
        <Fold title="Coins">Only your own key can decrypt your balance. The leaderboard shows kills, never coins.</Fold>
        <Fold title="Black market">Your offer is encrypted before it leaves your browser. The contract compares it with a locked price; only sold or not sold goes public.</Fold>
        <Fold title="Odds">
          <dl className="grid grid-cols-[1fr_auto] gap-y-0.5 tabular-nums">
            {CRATE_ODDS.map(([tier, chance]) => (
              <Fragment key={tier}>
                <dt>{tier}</dt>
                <dd>{chance}</dd>
              </Fragment>
            ))}
          </dl>
        </Fold>
        <Fold title="Contracts">
          <ul className="space-y-1">
            {CONTRACTS.map(([name, address]) => (
              <li key={address}>
                <a href={addressUrl(address)} target="_blank" rel="noopener noreferrer" className="text-fhe underline">
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </Fold>
      </div>
    </div>
  )
}

export function ControlsPanel() {
  return (
    <div>
      <dl className="stagger grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-base">
        {CONTROLS.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="font-semibold text-ink">{k}</dt>
            <dd className="text-ink/80">{v}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="mt-4 border-t border-white/10 pt-3 text-sm text-white/55">Medkits, bandages and inhalers go in your backpack (you start with 2 medkits and 2 inhalers). Armor and helmets apply on pickup.</p>
    </div>
  )
}
