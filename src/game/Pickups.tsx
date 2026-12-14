import * as THREE from 'three'
import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { SNOW } from '../map/theme'
import { pickupGeometry, pickupSurface } from './pickupArt'
import type { PlayerHandle } from '../player/Player'
import { sfx } from '../audio/sfx'
import { getHud, setHud } from '../ui/hudStore'
import { heal, setHelmet, startBoost, hasHelmet } from './effects'
import { PICKUP_INFO, PICKUP_REACH, PICKUP_RESPAWN_SEC, PICKUP_SPOTS, pickupEffect, type PickupKind } from './pickupRules'
import { FX_LAYER } from '../weapons/hitscan'
import { stowItem } from './backpack'
import { hasStarted } from './matchStore'

const noRay = () => {}

const models = new Map<PickupKind, ReturnType<typeof pickupGeometry>>()

let surface: THREE.MeshStandardMaterial | undefined

export function PickupModel({ kind }: { kind: PickupKind }) {
  let geometry = models.get(kind)
  if (!geometry) {
    geometry = pickupGeometry(kind, SNOW)
    models.set(kind, geometry)
  }
  surface ??= new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.84, map: pickupSurface(),
  })
  return <mesh geometry={geometry} material={surface} castShadow receiveShadow raycast={noRay} />
}

const PICKUP_DRAW_DIST = 40

/** Medkits, bandages, inhalers, armor and helmets lying around town; walk over one to take it if it helps. */
export function Pickups({ player }: { player: RefObject<PlayerHandle | null> }) {
  const items = useRef<Array<THREE.Group | null>>([])
  const backAt = useRef<number[]>(PICKUP_SPOTS.map(() => 0))
  useFrame((state) => {
    if (!hasStarted()) return // mounted behind the lobby so its models are ready; nothing is picked up there
    const t = state.clock.elapsedTime
    const pl = player.current
    const feet = pl && !pl.isDead() ? pl.getFeet() : null
    PICKUP_SPOTS.forEach((spot, i) => {
      const g = items.current[i]
      if (!g) return
      const up = t >= backAt.current[i]
      // far pickups are a few pixels but can be culled
      g.visible = up && state.camera.position.distanceTo(g.position) < PICKUP_DRAW_DIST
      if (!up) return
      if (!feet || Math.hypot(feet.x - spot.pos[0], feet.z - spot.pos[2]) > PICKUP_REACH) return
      // medkits, bandages and inhalers go in the backpack; armor and helmets apply at once
      if (spot.kind === 'medkit' || spot.kind === 'bandage' || spot.kind === 'inhaler') {
        if (!stowItem(spot.kind)) return
        backAt.current[i] = t + PICKUP_RESPAWN_SEC
        sfx.play('switch')
        setHud({ pickup: { label: `${PICKUP_INFO[spot.kind].label.split(' ')[0]} → backpack`, at: performance.now() } })
        return
      }
      const fx = pickupEffect(spot.kind, getHud().hp, hasHelmet())
      if (!fx) return
      if (fx.heal > 0) heal(fx.heal, fx.cap)
      if (fx.helmet) setHelmet(true)
      if (fx.boost) startBoost(fx.boost)
      backAt.current[i] = t + PICKUP_RESPAWN_SEC
      sfx.play('switch')
      setHud({ pickup: { label: PICKUP_INFO[spot.kind].label, at: performance.now() }, ...(fx.helmet ? { helmet: true } : {}) })
    })
  })
  return (
    <group>
      {PICKUP_SPOTS.map((spot, i) => (
        <group key={i} ref={(g) => { items.current[i] = g }} position={spot.pos}>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} raycast={noRay} onUpdate={(o) => o.layers.set(FX_LAYER)}>
            <ringGeometry args={[0.35, 0.39, 32]} />
            <meshBasicMaterial color={PICKUP_INFO[spot.kind].color} transparent opacity={0.34} depthWrite={false} />
          </mesh>
          <group rotation-y={i * 2.4}>
            <PickupModel kind={spot.kind} />
          </group>
        </group>
      ))}
    </group>
  )
}
