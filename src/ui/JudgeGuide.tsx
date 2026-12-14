import { ChevronIcon } from './icons'
import type { VaultTab } from './VaultCard'

/** The judge steps from README.md, each with a button that goes to the place where it happens. */
const STEPS: ReadonlyArray<{ title: string; text: string; go: VaultTab | 'play'; action: string }> = [
  { title: 'Daily claim', text: 'No match needed. A sealed random amount, decrypted only in your browser.', go: 'daily', action: 'Open Daily' },
  { title: 'Sealed crate', text: 'Start a match, walk to a glowing chest and press F. Then Esc, Leave to lobby.', go: 'play', action: 'Play' },
  { title: 'Peek as a stranger', text: 'Decrypt Vault, then let a brand-new key try. Zama refuses it.', go: 'rewards', action: 'Open Rewards' },
  { title: 'Sealed offer', text: 'Offer and dealer price stay encrypted. Only sold or not sold goes public.', go: 'market', action: 'Open market' },
]

export function JudgeGuide({ open, onToggle, onGo }: { open: boolean; onToggle: (open: boolean) => void; onGo: (to: VaultTab | 'play') => void }) {
  return (
    <section className="glass mb-2 min-h-0 overflow-y-auto">
      <button type="button" aria-expanded={open} onClick={() => onToggle(!open)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-bold uppercase tracking-wider text-fhe">
        Judging? Try the encrypted parts
        <ChevronIcon open={open} size={16} />
      </button>
      {open && (
        <ol className="space-y-2 px-3 pb-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex items-center gap-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-fhe/15 text-xs font-bold text-fhe">{i + 1}</span>
              <span className="min-w-0 flex-1 text-sm leading-snug text-ink/80">
                <b className="block text-ink">{s.title}</b>
                {s.text}
              </span>
              <button type="button" onClick={() => onGo(s.go)} className="btn-quiet shrink-0 px-2 py-1 text-xs">
                {s.action}
              </button>
            </li>
          ))}
          <li className="text-xs text-white/55">Sepolia is slow: a decryption takes seconds, an offer about a minute. No wallet or ETH needed.</li>
        </ol>
      )}
    </section>
  )
}
