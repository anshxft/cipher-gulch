import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { findActor, livingActors } from '../bots/actors'
import { BotModel, type BotLook } from '../bots/BotModel'
import type { BotOutfit } from '../bots/botOutfits'
import { getHud } from '../ui/hudStore'
import { spawnWorldTracer } from '../weapons/fxBus'
import { pushFrame, replay, stopReplay, type Pose } from './deathReplay'

const RECORD_EVERY = 0.05
const CROUCH_EYE = 1.3
/** you, in the game's gold, so you stand out from the street in either map */
const YOU: BotOutfit = { coat: '#c99a2e', vest: '#4a3322', hat: 'cowboy', hatColor: '#3b2616' }

/** Remembers where everyone was while you are alive, and stands in for you while the replay plays. */
export function ReplayGhost() {
  const group = useRef<THREE.Group>(null)
  const look = useRef<BotLook>({ anim: 'idle', flash: 0, muzzle: 0, speed: 0, turn: 0, twist: 0, reverse: false, upperAim: true, aimPitch: 0, crouch: false, reloading: false, hitAt: -Infinity, hitHead: false })
  const recorded = useRef(0)
  const wasDead = useRef(false)
  const shown = useRef(false)

  useFrame(({ camera }, rawDt) => {
    const dead = getHud().dead
    // not the game clock: that starts again from zero after a pause
    const now = performance.now() / 1000
    if (wasDead.current && !dead) {
      // a new life: forget the last one
      replay.frames.length = 0
      stopReplay()
    }
    wasDead.current = dead

    if (!dead && now - recorded.current >= RECORD_EVERY) {
      recorded.current = now
      const who: Record<string, Pose> = {}
      for (const a of livingActors()) {
        if (a.kind === 'player') continue
        const f = a.feet()
        const [dx, dz] = a.facing?.() ?? [0, -1]
        who[a.id] = [f.x, f.y, f.z, Math.atan2(-dx, -dz), a.eye().y - f.y]
      }
      const feet = findActor('player')?.feet()
      if (feet) who.player = [feet.x, feet.y, feet.z, camera.rotation.y, camera.position.y - feet.y]
      pushFrame(replay.frames, { t: now, who })
    }

    const g = group.current
    const shot = replay.shot
    if (g) g.visible = !!shot
    if (!shot) {
      shown.current = false
      return
    }
    const [x, y, z, yaw, eye] = shot.victim
    g?.position.set(x, y, z)
    g?.rotation.set(0, yaw, 0)
    const l = look.current
    l.anim = shot.fell ? 'death' : shot.speed > 3.2 ? 'run' : shot.speed > 0.5 ? 'walk' : 'shoot'
    l.speed = Math.min(shot.speed, 6)
    l.crouch = eye < CROUCH_EYE
    l.muzzle = Math.max(0, l.muzzle - rawDt)
    // the shot that got you, once, from just under the borrowed eyes
    if (shot.fell && !shown.current) {
      shown.current = true
      const [ex, ey, ez] = shot.eye
      spawnWorldTracer(new THREE.Vector3(ex, ey - 0.25, ez), new THREE.Vector3(x, y + 1.1, z))
    }
  })

  return (
    <group ref={group} visible={false}>
      <BotModel look={look} color="#6b6b3a" outfit={YOU} />
    </group>
  )
}
