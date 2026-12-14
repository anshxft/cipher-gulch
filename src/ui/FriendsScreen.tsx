import { Council } from './Council'
import { useEffect, useState, type ReactNode } from 'react'
import { setLobby } from '../game/boot'
import { MODES } from '../game/lobbyConfig'
import { DEFAULT_PROFILE, renameProfile, useProfile } from '../game/profile'
import { useWorldReady } from '../game/worldReady'
import { useChain } from '../chain/chainStore'
import { isTouchDevice } from '../input/touch'
import { setEditingLayout } from '../input/touchLayout'
import { MAP, MAPS, pickMap, usePickedMap, type MapId } from '../map/theme'
import { getNet, joinRoom, leaveRoom, savedRoom, sendNet, useNet } from '../net/netStore'
import { createLink, inviteLink, roomCodeFrom } from '../net/relayUrl'
import { SettingsIcon } from './icons'
import { uiSound } from './uiSound'

const CODE_LENGTH = 4
const MAX_PLAYERS = 4
const field = 'min-w-0 rounded-[3px] border border-white/20 bg-black/40 px-3 py-2 text-lg font-semibold text-ink outline-none focus:border-accent short:py-1 short:text-base'
const label = 'text-sm font-semibold uppercase tracking-widest text-ink/60'

/** Comes back to a room after a reload, or opens one once the picked map has loaded. */
function useReturnToRoom(name: string) {
  useEffect(() => {
    if (getNet().status !== 'idle') return
    const url = new URL(window.location.href)
    const invited = roomCodeFrom(url.searchParams.get('room'))
    const saved = savedRoom()
    if (url.searchParams.has('create')) {
      url.searchParams.delete('create')
      window.history.replaceState(window.history.state, '', url)
      void joinRoom('', name, MODES.friends.sec)
    } else if (saved && (!invited || invited === saved.room)) void joinRoom(saved.room, name, MODES.friends.sec)
  }, [])
}

function MapCards({ picked }: { picked: MapId }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(MAPS) as MapId[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === picked}
          onClick={() => pickMap(id)}
          className={`relative aspect-[16/8] overflow-hidden rounded-[3px] border-2 text-left short:aspect-[16/6] ${id === picked ? 'border-accent' : 'border-white/10 hover:border-white/50'}`}
        >
          <img src={MAPS[id].image} alt="" className={`absolute inset-0 h-full w-full object-cover ${id === picked ? '' : 'brightness-[0.55]'}`} />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-2 pb-1 pt-4 text-lg font-bold uppercase tracking-wide text-white short:text-sm">{MAPS[id].name}</span>
        </button>
      ))}
    </div>
  )
}

/** Before there is a room: your name, the map for a new one, or a friend's code. */
function Entry({ name, busy }: { name: string; busy: boolean }) {
  const picked = usePickedMap()
  // a code from an invite link, or the room this tab lost: joining it is then the main button. Read each time, not
  // kept: a refused join forgets both, and the button goes with them
  const offered = roomCodeFrom(new URLSearchParams(window.location.search).get('room') || savedRoom()?.room || '')
  const [code, setCode] = useState(offered)
  const join = (room: string) => void joinRoom(room, name, MODES.friends.sec)
  const create = () => {
    // another map is another town: load it first, the room opens when it is up
    if (picked !== MAP) window.location.replace(createLink(window.location.href, picked))
    else void joinRoom('', name, MODES.friends.sec)
  }
  return (
    <div className="grid gap-3 short:gap-2">
      <input aria-label="Your name" placeholder="Your name" defaultValue={name} maxLength={16} onBlur={(e) => renameProfile(e.target.value)} className={field} />
      {offered.length === CODE_LENGTH && (
        <button type="button" className="btn-primary w-full py-3 text-xl tracking-[0.18em] short:py-2 short:text-lg" disabled={busy} onClick={() => join(offered)}>
          {savedRoom()?.room === offered ? 'Rejoin' : 'Join'} room {offered}
        </button>
      )}
      <span className={label}>Map for your room</span>
      <MapCards picked={picked} />
      <button type="button" className={`${offered.length === CODE_LENGTH ? 'btn-quiet' : 'btn-primary'} w-full py-3 text-xl tracking-[0.18em] short:py-2 short:text-lg`} disabled={busy} onClick={create}>
        Create a room
      </button>
      <span className={label}>Or join a friend</span>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (code.length === CODE_LENGTH) join(code)
        }}
      >
        <input aria-label="Room code" placeholder="Room code or link" value={code} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(roomCodeFrom(e.target.value))} className={`${field} flex-1 tracking-[0.3em]`} />
        <button type="submit" className="btn-quiet px-5 text-lg" disabled={busy || code.length !== CODE_LENGTH}>
          Join
        </button>
      </form>
    </div>
  )
}

/** Inside a room: its code, the invite link, the map and the rules. */
function RoomDetails({ room }: { room: string }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (copy === 'idle') return
    const timer = setTimeout(() => setCopy('idle'), 2500)
    return () => clearTimeout(timer)
  }, [copy])
  const copyLink = () => {
    // no clipboard on an insecure page or an old browser: say so, the code is right beside the button
    const written = navigator.clipboard?.writeText(inviteLink(window.location.href, room, MAP)) ?? Promise.reject(new Error('no clipboard'))
    void written.then(() => setCopy('copied'), () => setCopy('failed'))
  }
  return (
    <div className="grid gap-3 short:gap-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className={label}>Room code</span>
          <div className="text-5xl font-extrabold tracking-[0.3em] text-accent-hi short:text-3xl">{room}</div>
        </div>
        <button type="button" className="btn-quiet px-3 py-2 text-base" onClick={copyLink}>
          {{ idle: 'Copy invite link', copied: 'Link copied', failed: 'Copy failed, share the code' }[copy]}
        </button>
      </div>
      <div className="relative aspect-[16/6] overflow-hidden rounded-[3px] border border-white/15 short:aspect-[16/3]">
        <img src={MAPS[MAP].image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-3 pb-1.5 pt-6">
          <div className="text-xl font-bold uppercase tracking-wide text-white short:text-base">{MAPS[MAP].name}</div>
          <div className="text-sm text-ink/80 short:hidden">First to {MODES.friends.kills} kills, {MODES.friends.sec / 60} minutes. For another map, leave and create a new room.</div>
        </div>
      </div>
      <p className="text-sm text-ink/60 short:hidden">With two or more players the match is recorded on-chain: sealed crates, sealed rewards and a hidden bounty.</p>
    </div>
  )
}

/** Who is here, one row per place in the room. */
function PlayerList({ name }: { name: string }) {
  const net = useNet((n) => n)
  const joined = net.status === 'joined'
  const rows = joined ? [{ id: net.you, name }, ...net.peers] : []
  return (
    <section className="glass min-h-0 overflow-y-auto p-3 short:p-2">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-xl font-bold uppercase tracking-wide short:text-base">In the room</h3>
        <span className="text-lg font-bold tabular-nums text-accent">
          {rows.length}/{MAX_PLAYERS}
        </span>
      </div>
      <ul aria-live="polite" className="grid gap-1.5">
        {Array.from({ length: MAX_PLAYERS }, (_, i) => {
          const p = rows[i]
          return (
            <li key={p?.id ?? i} className={`flex items-center gap-2 rounded-[3px] px-3 py-2 short:py-1 ${p ? 'bg-white/10 animate-[log-in_0.3s_ease-out]' : 'border border-dashed border-white/15 text-ink/40'}`}>
              <span className={`h-2 w-2 shrink-0 rounded-full ${p ? 'bg-success' : 'bg-white/20'}`} />
              <span className="min-w-0 flex-1 truncate text-lg font-semibold short:text-base">{p ? p.name : 'Waiting for a friend'}</span>
              {p?.id === net.you && <span className="text-xs font-bold uppercase tracking-wider text-ink/60">You</span>}
              {p && p.id === net.host && <span className="rounded bg-accent px-1.5 text-xs font-bold uppercase tracking-wider text-on-accent">Host</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The bottom of the room: the host's Start, or a guest waiting for it. */
function StartBar({ onStart, hint }: { onStart: () => void; hint: ReactNode }) {
  const net = useNet((n) => n)
  const ready = useWorldReady()
  const hosting = net.host === net.you
  const hostName = net.peers.find((p) => p.id === net.host)?.name
  // everyone who never typed a name is "Player": naming that host would only confuse
  const hostLabel = hostName === DEFAULT_PROFILE.name ? 'the host' : hostName
  const alone = net.peers.length === 0
  // a round begun before the chain server answers is practice for the whole room
  const connecting = useChain((s) => s.mode === 'checking' && !s.slow)
  return (
    <div className="grid gap-2">
      {hosting ? (
        <>
        {alone && <p className="text-center text-base text-warn short:text-sm">On your own this is practice, not recorded on-chain.</p>}
        <button
          type="button"
          className="btn-primary w-full py-3 text-2xl tracking-[0.2em] short:py-2 short:text-xl"
          disabled={!ready || connecting}
          onClick={() => {
            sendNet({ t: 'begin' })
            onStart()
          }}
        >
          {!ready ? 'Loading' : connecting ? 'Connecting to chain…' : alone ? 'Practice alone' : 'Start match'}
        </button>
        </>
      ) : (
        <p role="status" className="animate-pulse rounded-[3px] border border-accent/50 bg-black/50 px-3 py-3 text-center text-lg font-bold uppercase tracking-wider text-accent-hi short:py-2 short:text-base">
          {hostLabel ? `Waiting for ${hostLabel} to start` : 'Waiting for the host to come back'}
        </p>
      )}
      {hint}
    </div>
  )
}

/**
 * The match has started: everyone in the room gets this at once. A browser only hands over the mouse after a click,
 * so on a computer each player clicks once; phones go straight in.
 */
function EnterPrompt({ onStart, hint }: { onStart: () => void; hint: ReactNode }) {
  const ready = useWorldReady()
  useEffect(() => {
    if (ready && isTouchDevice()) onStart()
  }, [ready])
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/85 text-center">
      <div className="animate-[loot-pop_0.55s_cubic-bezier(0.16,1,0.3,1)] text-5xl font-extrabold uppercase tracking-wider text-accent-hi short:text-3xl">Match started</div>
      <button type="button" autoFocus className="btn-primary px-10 py-4 text-2xl tracking-[0.2em] short:py-2 short:text-xl" disabled={!ready} onClick={onStart}>
        {ready ? 'Click to enter' : 'Loading the town'}
      </button>
      {hint}
    </div>
  )
}

/** With Friends has its own screen: make or join a room, see who is in it, and the host starts for everyone. */
export function FriendsScreen({ onStart, onSettings, hint }: { onStart: () => void; onSettings: () => void; hint: ReactNode }) {
  const net = useNet((n) => n)
  const name = useProfile().name
  const joined = net.status === 'joined'
  useReturnToRoom(name)
  return (
    <div {...uiSound} data-screen="friends" className="absolute inset-0 flex flex-col overflow-hidden bg-black/55 font-ui text-ink backdrop-blur-sm">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/60 pb-2 pl-[max(0.75rem,var(--sal))] pr-[max(0.75rem,var(--sar))] pt-[max(0.5rem,var(--sat))] short:pb-1">
        <button
          type="button"
          className="shrink-0 whitespace-nowrap btn-quiet px-4 py-1.5 text-base short:py-1"
          onClick={() => {
            leaveRoom()
            setLobby({ mode: 'classic' })
          }}
        >
          {joined ? 'Leave room' : 'Back'}
        </button>
        <h2 className="text-center text-2xl font-extrabold uppercase tracking-[0.18em] text-white short:text-lg max-sm:text-base">Play with friends</h2>
        <button type="button" aria-label="Settings" title="Settings" onClick={onSettings} className="grid h-9 w-11 place-items-center text-ink/70 hover:text-white">
          <SettingsIcon />
        </button>
      </header>
      <div className="mx-auto grid min-h-0 w-full max-w-4xl flex-1 grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] content-start gap-3 overflow-y-auto py-3 pl-[max(0.75rem,var(--sal))] pr-[max(0.75rem,var(--sar))] max-sm:grid-cols-1 short:gap-2 short:overflow-hidden short:py-2">
        <section className="glass flex min-h-0 flex-col gap-3 overflow-y-auto p-4 short:gap-2 short:p-2">
          {/* above the form: below it, a phone screen cut it off */}
          {net.message && <p role="status" className={`shrink-0 text-base font-semibold ${net.status === 'error' ? 'text-danger-hi' : 'text-warn'}`}>{net.message}</p>}
          {!joined && <Council />}
          {joined ? <RoomDetails room={net.room} /> : <Entry name={name} busy={net.status === 'connecting'} />}
          {joined && (
            <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto border-t border-white/10 bg-on-accent p-3 short:-bottom-2 short:-mx-2 short:-mb-2 short:p-2">
              <StartBar onStart={onStart} hint={hint} />
              {isTouchDevice() && (
                <button type="button" onClick={() => setEditingLayout(true)} className="btn-quiet mt-2 w-full px-3 py-2 text-base short:py-1">
                  Edit controls
                </button>
              )}
            </div>
          )}
        </section>
        <PlayerList name={name} />
      </div>
      {joined && net.running && <EnterPrompt onStart={onStart} hint={hint} />}
    </div>
  )
}
