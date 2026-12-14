import { WinterFilm } from './WinterFilm'
import { usePickedMap } from '../map/theme'
import './winter.css'
import './career.css'
import { useEffect, useState, type ReactNode } from 'react'
import { useLobby } from '../game/boot'
import { FriendsScreen } from './FriendsScreen'
import { updateSettings, useSettings } from './settings'
import { ExitFullscreenIcon, FullscreenIcon, SettingsIcon, SoundOffIcon, SoundOnIcon } from './icons'
import { LeftCards, NameCard } from './LobbyCards'
import { ControlsPanel, LoadoutPanel, PlayPanel, ZamaPanel } from './LobbyPanels'
import { uiSound } from './uiSound'
import { VaultCard, type VaultTab } from './VaultCard'
import { JudgeGuide } from './JudgeGuide'
import { GulchTotal } from './GulchTotal'

type Tab = 'loadout' | 'play' | 'zama' | 'controls'
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'play', label: 'Play' },
  { id: 'loadout', label: 'Loadout' },
  { id: 'zama', label: 'Zama' },
  { id: 'controls', label: 'Controls' },
]
const TITLES: Record<Tab, string> = { loadout: 'Loadout', play: 'Play', zama: 'Zama', controls: 'Controls' }


function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid w-8 place-items-center text-ink/70 sm:w-11 transition-colors hover:bg-white/10 hover:text-white"
    >
      {children}
    </button>
  )
}

function useFullscreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggle = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {})
  return { on, toggle }
}

function TopBar({ tab, onTab, onSettings }: { tab: Tab | null; onTab: (t: Tab | null) => void; onSettings: () => void }) {
  const fullscreen = useFullscreen()
  const lastVolume = useSettings((s) => s.lastVolume)
  const muted = useSettings((s) => s.master) === 0
  return (
    <header className="absolute inset-x-0 top-0 z-20 grid animate-[drop_0.4s_var(--ease-out)_backwards] h-[calc(3.5rem+var(--sat))] grid-cols-[1fr_auto_1fr] border-b pl-[var(--sal)] pr-[var(--sar)] pt-[var(--sat)] short:h-[calc(2.75rem+var(--sat))] border-white/10 bg-gradient-to-b from-black/80 to-black/45 backdrop-blur-md">
      <button className="gulch-home cursor-pointer" type="button" aria-label="Cipher Gulch home" title="Home" onClick={() => onTab(tab ? null : 'play')}>
        <img src="/logo.svg" alt="" width="52" height="52" />
        <img src="/cipher-gulch.svg" alt="" width="194" height="24" />
      </button>
      <nav className="flex items-stretch gap-0.5" aria-label="Menu">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => onTab(id)}
            className={`border-b-[3px] px-1.5 text-sm font-bold uppercase tracking-[0.04em] transition-colors sm:px-6 sm:text-lg sm:tracking-[0.18em] ${tab === id ? 'border-accent bg-white/[0.06] text-white' : 'border-transparent text-ink/60 hover:bg-white/5 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="gulch-tools flex items-stretch justify-end">
        <IconButton label="Settings" onClick={onSettings}>
          <SettingsIcon />
        </IconButton>
        <IconButton label={fullscreen.on ? 'Exit full screen' : 'Full screen'} onClick={fullscreen.toggle}>
          {fullscreen.on ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        </IconButton>
        <IconButton label={muted ? 'Sound on' : 'Sound off'} onClick={() => updateSettings({ master: muted ? lastVolume : 0 })}>
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </IconButton>
      </div>
    </header>
  )
}

/**
 * Start-up lobby over the blurred town (App.tsx): a thin
 * top bar, news and missions on the left, the vault and the open menu panel on the right.
 */
export function Lobby({ onStart, onSettings, hint }: { onStart: () => void; onSettings: () => void; hint: ReactNode }) {
  const [tab, setTab] = useState<Tab | null>('play') // the map choice and Start are on screen from the first moment
  const [vaultOpen, setVaultOpen] = useState(false)
  const [vaultTab, setVaultTab] = useState<VaultTab>('rewards')
  const [guideOpen, setGuideOpen] = useState(false)
  const picked = usePickedMap()
  const friends = useLobby().mode === 'friends'
  // any menu button closes the vault, so what it asks for is never hidden behind it
  const showTab = (next: Tab | null) => {
    setVaultOpen(false)
    setTab(next)
  }
  if (friends) return <FriendsScreen onStart={onStart} onSettings={onSettings} hint={hint} />
  return (
    <div {...uiSound} className="winter absolute inset-0 overflow-hidden bg-[#101114] font-ui text-ink">
      <WinterFilm key={picked} scene="Lobby" sand={picked === 'sand'} />
      <div className="winter-shade absolute inset-0" />
      <TopBar tab={tab} onTab={showTab} onSettings={onSettings} />
      <GulchTotal />
      {tab === null ? (
        <main className="career">
          <section className="record">
            <button className="back-play" onClick={() => showTab('play')}>
              ‹ Back to play
            </button>
            <NameCard />
            <LeftCards onOpenLoadout={() => showTab('loadout')} />
          </section>
          <aside className="archive">
            <JudgeGuide
              open={guideOpen}
              onToggle={setGuideOpen}
              onGo={(to) => {
                if (to === 'play') return showTab('play')
                setVaultTab(to)
                setVaultOpen(true)
                setGuideOpen(false) // make room for the vault
              }}
            />
            <VaultCard open={vaultOpen} onOpen={setVaultOpen} tab={vaultTab} onTab={setVaultTab} />
          </aside>
        </main>
      ) : (
        <section key={tab} className="winter-panel">
          {tab === 'play' ? (
            <>
              <PlayPanel onStart={onStart} hint={hint} />
              <button className="mt-2 text-sm uppercase tracking-widest text-white/80 hover:text-accent" onClick={() => showTab(null)}>
                Profile &amp; Vault
              </button>
              <button
                className="mt-2 block w-full text-sm uppercase tracking-widest text-fhe hover:text-white"
                onClick={() => {
                  setGuideOpen(true)
                  showTab(null)
                }}
              >
                Judging? Try the FHE parts
              </button>
            </>
          ) : (
            <div className="field-menu">
              <button className="back-play" onClick={() => showTab('play')}>
                ‹ Back to play
              </button>
              <h2>{TITLES[tab]}</h2>
              {tab === 'controls' ? <ControlsPanel /> : tab === 'zama' ? <ZamaPanel /> : <LoadoutPanel />}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
