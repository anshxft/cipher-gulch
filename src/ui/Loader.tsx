import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { getLobby } from '../game/boot'
import { MODES } from '../game/lobbyConfig'
import { useLoadingStage, assetPercent } from '../game/loading'
import { useWorldReady } from '../game/worldReady'
import { LoadScreen } from './LoadScreen'

/** All true: each line is something the game really does. */
const TIPS = [
  'Medkits, bandages and inhalers go in your backpack. You start with 2 medkits and 2 inhalers.',
  'Armor and helmets apply the moment you pick them up.',
  'A gun you pick up in the match replaces your primary weapon.',
  'One player is marked as the secret bounty each round. The target is revealed after the match.',
  'A crate’s roll stays encrypted until you open it.',
]
const TIP_MS = 4500

function assetStage(item: string, active: boolean) {
  if (!active) return 'Preparing map'
  if (/\/textures\//i.test(item)) return 'Loading terrain'
  if (/\/models\/silver\//i.test(item)) return 'Loading buildings'
  if (/\.(glb|gltf)$/i.test(item)) return 'Loading models'
  if (/\.(mp3|ogg|wav)$/i.test(item)) return 'Loading sounds'
  return 'Loading assets'
}

/** Full-screen loading screen: the town, map and mode, real asset progress, a rotating tip. Fades out once everything is ready. */
export function Loader() {
  const warmup = useLoadingStage()
  const active = useProgress(s => s.active)
  const label = useProgress(s => assetStage(s.item, s.active))
  const estimate = useProgress(s => assetPercent(0, s.loaded, s.total))
  const [best, setBest] = useState(estimate)
  if (estimate > best) setBest(estimate)
  const worldReady = useWorldReady()
  const [gone, setGone] = useState(false)
  // friends rooms have no secret bounty, so that tip is left out there
  const tips = getLobby().mode === 'friends' ? TIPS.filter((t) => !t.includes('secret bounty')) : TIPS
  const [tip, setTip] = useState(() => Math.floor(Math.random() * tips.length))
  // files can finish before the world is built: wait for both
  const done = worldReady && !active
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setGone(true), 700)
    return () => clearTimeout(id)
  }, [done])
  useEffect(() => {
    if (done) return
    const id = setInterval(() => setTip((t) => (t + 1) % tips.length), TIP_MS)
    return () => clearInterval(id)
  }, [done])
  const pct = done ? 100 : Math.max(best, warmup.percent)
  const stage = done ? 'Ready' : worldReady ? 'Finishing assets' : warmup.percent ? warmup.label : label
  if (gone) return null
  return (
    <div
      className="absolute inset-0 z-50 font-ui text-ink transition-opacity duration-700"
      style={{ opacity: done ? 0 : 1 }}
      role="progressbar"
      aria-valuetext={done ? stage : stage + `, approximately ${pct}%`}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Loading"
    >
      <LoadScreen mode={MODES[getLobby().mode].label} stage={stage} pct={pct} tip={tips[tip % tips.length]} />
    </div>
  )
}
