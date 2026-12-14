import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FX_LAYER } from '../weapons/hitscan'
import { flockIndices, writeFlock } from './winterFlight'

const ignore = () => {}

export function WinterBirds() {
  const mesh = useRef<THREE.Mesh>(null)
  const position = useMemo(() => new THREE.BufferAttribute(new Float32Array(108), 3).setUsage(THREE.DynamicDrawUsage), [])
  const bounds = useMemo(() => new THREE.Sphere(new THREE.Vector3(0,0,3), 7), [])
  const elapsed = useRef(0)
  useFrame((_, dt) => {
    const flock = mesh.current
    if (!flock) return
    elapsed.current += Math.min(dt, 0.1)
    const t = elapsed.current
    const a = t * 0.117 - 0.85
    flock.position.set(53 * Math.cos(a), 34 + 3 * Math.sin(t * 0.24), 53 * Math.sin(a))
    flock.rotation.y = Math.PI - a
    writeFlock(position.array as Float32Array, t)
    position.needsUpdate = true
  })
  return (
    <mesh ref={mesh} raycast={ignore} onUpdate={o => o.layers.set(FX_LAYER)}>
      <bufferGeometry boundingSphere={bounds}>
        <bufferAttribute attach="index" args={[new Uint16Array(flockIndices), 1]} />
        <primitive attach="attributes-position" object={position} />
      </bufferGeometry>
      <meshBasicMaterial color="#383d42" side={THREE.DoubleSide} forceSinglePass />
    </mesh>
  )
}
