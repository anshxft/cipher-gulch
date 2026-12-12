import { useEffect, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { PlayerHandle } from '../player/Player'
import { sfx } from '../audio/sfx'
import { damageTarget } from '../weapons/targets'
import { impact } from '../weapons/particles'
import { useLobby } from './boot'
import { BombModel } from './BombModel'
import { DEFUSE_REACH, tickBombs } from './bombSquad'
import { BOMB_SPOTS } from './bombSpots'
import { getBombs, resetBombs, setBombs, useBombs } from './bombStore'
import { endMatchNow, isMatchLive } from './matchStore'

const BLAST_RADIUS = 9
/** a new bomb is never planted this close to the player: finding it is the game */
const PLANT_CLEAR = 25
const MESSAGES = { planted: 'Bomb planted. Find it on the map', defused: 'Bomb defused', blast: 'A bomb went off' } as const

/** Runs Bomb Squad: does nothing in the other modes. */
export function Bombs({ player }: { player: RefObject<PlayerHandle | null> }) {
  const on = useLobby().mode === 'bomb'
  const spot = useBombs((s) => s.live?.spot ?? null)

  useEffect(() => {
    resetBombs()
  }, [on])

  useFrame((_, rawDt) => {
    const pl = player.current
    if (!on || !pl || !isMatchLive()) return
    const s = getBombs()
    const feet = pl.getFeet()
    const at = s.live ? BOMB_SPOTS[s.live.spot] : null
    const near = !!at && !pl.isDead() && Math.hypot(feet.x - at[0], feet.z - at[2]) < DEFUSE_REACH
    const { state, event } = tickBombs(s, Math.min(rawDt, 0.25), near && pl.input().interact, BOMB_SPOTS.length, Math.random, (i) => Math.hypot(feet.x - BOMB_SPOTS[i][0], feet.z - BOMB_SPOTS[i][2]) > PLANT_CLEAR)
    if (event === 'planted') sfx.play('step', 1.6)
    if (event === 'blast' && at) {
      for (let i = 0; i < 24; i += 1) impact('dust', [at[0] + (Math.random() - 0.5) * 5, Math.random() * 2.5, at[2] + (Math.random() - 0.5) * 5], [0, 1, 0])
      if (!pl.isDead() && Math.hypot(feet.x - at[0], feet.z - at[2]) < BLAST_RADIUS) damageTarget('player', 400, false, 'Bomb')
    }
    setBombs({ ...s, ...state, near, message: event ? { text: MESSAGES[event], at: performance.now() } : s.message })
    if (state.result) endMatchNow(state.result === 'won' ? 'player' : null)
  })

  if (!on || spot === null) return null
  return (
    <group position={BOMB_SPOTS[spot]}>
      <BombModel />
    </group>
  )
}
