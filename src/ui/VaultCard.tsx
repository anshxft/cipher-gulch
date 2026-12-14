import { useState } from 'react'
import { useChain } from '../chain/chainStore'
import { BlackMarket } from './BlackMarket'
import { ChevronIcon } from './icons'
import { RewardsVault } from './RewardsVault'
import { VaultPanel } from './VaultPanel'

const TABS = [
  { id: 'rewards', label: 'Rewards' },
  { id: 'market', label: 'Black market' },
  { id: 'daily', label: 'Daily' },
] as const
export type VaultTab = (typeof TABS)[number]['id']

/**
 * The Zama vault: match rewards, the black market and the daily vault behind one card.
 * Once opened, all three stay mounted, so an offer in flight survives a tab switch or closing the card.
 */
export function VaultCard({ open, onOpen, tab, onTab: setTab }: { open: boolean; onOpen: (open: boolean) => void; tab: VaultTab; onTab: (tab: VaultTab) => void }) {
  const [used, setUsed] = useState(open)
  // opened from outside (the judge guide): mount the tabs then too
  if (open && !used) setUsed(true)
  /** Bumped after each offer: the rewards tab reloads and locks again, its old number is out of date. */
  const [offers, setOffers] = useState(0)
  // a tab opened while the server was still asleep reads again once it is live
  const live = String(useChain((s) => s.mode === 'online'))

  const toggle = () => {
    onOpen(!open)
  }

  return (
    <section data-vault={open ? 'open' : 'closed'} className={`glass flex animate-[rise_0.35s_var(--ease-out)_backwards] min-h-0 flex-col self-end overflow-hidden ${open ? 'w-full' : 'shrink-0'}`}>
      <button type="button" aria-expanded={open} onClick={toggle} className="group flex w-full shrink-0 items-center gap-2 px-3 py-2 text-left text-base font-bold uppercase tracking-wide hover:bg-white/5">
        <img src="/Seal.webp" alt="" width="58" height="58"/>
        <span className="vault-heading">Zama vault <small>Encrypted data · Sepolia testnet</small></span>
        <span className="vault-state">{live === 'true' ? 'Online' : 'Not connected'}</span>
        <ChevronIcon open={open} size={18} className="text-white/60" />
      </button>
      {used && (
        <div className={open ? 'flex min-h-0 animate-[rise_0.3s_var(--ease-out)_backwards] flex-col' : 'hidden'}>
          <p className="shrink-0 px-3 text-xs text-white/55">
            <span className="text-fhe">Yellow</span> means locked on-chain. Zama FHEVM, Sepolia test network.
          </p>
          <div className="relative mt-2 flex shrink-0 border-b border-white/10 px-2" aria-label="Vault sections">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`flex-1 py-2 text-sm font-bold uppercase tracking-wider transition-colors ${tab === id ? 'text-white' : 'text-ink/60 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
            {/* one underline that slides to the open tab */}
            <span aria-hidden className="absolute bottom-0 left-2 h-[3px] w-[calc((100%-1rem)/3)] bg-fhe transition-transform duration-300 ease-out" style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
          </div>
          <div className="min-h-0 overflow-y-auto p-2">
            <div hidden={tab !== 'rewards'} className="animate-[rise_0.25s_var(--ease-out)_backwards]">
              <RewardsVault key={`${offers}-${live}`} />
            </div>
            <div hidden={tab !== 'market'} className="animate-[rise_0.25s_var(--ease-out)_backwards]">
              <BlackMarket key={live} onSettled={() => setOffers((n) => n + 1)} />
            </div>
            <div hidden={tab !== 'daily'} className="animate-[rise_0.25s_var(--ease-out)_backwards]">
              <VaultPanel key={live} />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
