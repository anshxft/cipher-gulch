import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Vec3 } from './building'
import { isIndoors } from '../scene/weather'
import { renderBudget } from '../scene/renderBudget'

/** One shadowless pool of warm light, faded to black before changing fixtures. */
export function LanternLight({ lamps }: { lamps: Vec3[] }) {
  const light = useRef<THREE.PointLight>(null)
  const dust = useRef<THREE.Points>(null)
  const target = useRef<Vec3 | undefined>(undefined)
  const motes = useMemo(() => Float32Array.from({ length: 144 }, (_, i) => Math.sin(i * 81.37 + i * i) * .87), [])
  useFrame(({ camera, clock }, dt) => {
    const l = light.current, cloud = dust.current
    if (!l || !cloud) return
    const p = camera.position
    let best = 36
    let next: Vec3 | undefined
    if (renderBudget.drawDistance > 100 && isIndoors(p.x, p.y, p.z)) {
      for (const a of lamps) {
        if (Math.abs(p.y - a[1]) > 1.8) continue
        const d = (p.x - a[0]) ** 2 + (p.z - a[2]) ** 2
        if (d < best) { best = d; next = a }
      }
    }
    const t = clock.elapsedTime
    const strength = next && next === target.current ? (1 - best / 36) * (4.7 + .18 * Math.sin(t * 7) + .11 * Math.sin(t * 13)) : 0
    l.intensity = THREE.MathUtils.damp(l.intensity, strength, 9, dt)
    if (l.intensity < .06 && next !== target.current) {
      target.current = next
      if (next) l.position.set(next[0], next[1] - .23, next[2])
    }
    cloud.visible = l.intensity > .18
    cloud.position.copy(l.position)
    cloud.position.y += Math.sin(t * .42) * .1 - .4
    cloud.rotation.y = t * .065
  })
  return <>
    <pointLight ref={light} color="#ffaf59" intensity={0} distance={4.8} decay={2} />
    <points ref={dust} visible={false} raycast={() => {}}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[motes, 3]} /></bufferGeometry>
      <pointsMaterial color="#ffdeb1" size={.009} transparent opacity={.28} depthWrite={false} />
    </points>
  </>
}
