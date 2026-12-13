import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { buildBuilding, FLOOR_H, type Solid } from './building'
import { DISTRICT_BUILDINGS, DISTRICT_NAMED, PROCEDURAL_SHOPS } from './town'
import { SNOW } from './theme'

const paint = {
  Bank: '#8a5a44', Barber: '#679688', Exchange: '#5c7586',
  Post: '#a45744', Barn: '#a45744', Cabin: '#976843',
}
type Style = keyof typeof paint
const shops: Record<string, Style> = {
  BANK: 'Bank', STABLE: 'Barn', BARBER: 'Barber', TELEGRAPH: 'Exchange',
  LIVERY: 'Barn', SCHOOL: 'Barn', CHAPEL: 'Barn', JAIL: 'Bank',
  DOCTOR: 'Barber', 'POST OFFICE': 'Post', MERCANTILE: 'Exchange',
}
const key = (s: Solid) => s.pos.join(',') + '/' + s.size.join(',')
const walls = new Map<string, string>()
const transforms = new Map<Style, THREE.Matrix4[]>()
if (SNOW) {
  const named = [...PROCEDURAL_SHOPS, ...DISTRICT_NAMED]
  const plots = [...PROCEDURAL_SHOPS.map(p => p.def), ...DISTRICT_BUILDINGS]
  plots.forEach((def, i) => {
    const shop = named.find(p => p.def === def)
    const side = shop?.front ?? def.doors[0].side
    const style = shop ? shops[shop.name] ?? 'Post' : i % 3 ? 'Cabin' : 'Barn'
    const yaw = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 }[side]
    const across = side === 'e' || side === 'w'
    const matrix = new THREE.Matrix4().makeRotationY(yaw)
      .scale(new THREE.Vector3((across ? def.d : def.w) / 10, 1, (across ? def.w : def.d) / 10))
      .setPosition(def.x, def.floors * FLOOR_H + 0.49, def.z)
    if (!transforms.has(style)) transforms.set(style, [])
    transforms.get(style)!.push(matrix)
    // Reuse the exact cut walls, including upper windows and balcony openings.
    for (const wall of buildBuilding(def)) {
      if (wall.color === def.color) walls.set(key(wall), paint[style])
    }
  })
}

export const historicPaint = (solid: Solid) => SNOW ? walls.get(key(solid)) : undefined

export function Heritage() {
  const { nodes } = useGLTF('/models/heritage.glb')
  const batches = useMemo(() => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true })
    return Array.from(transforms, ([style, placements]) => {
      const mesh = new THREE.InstancedMesh((nodes[style] as THREE.Mesh).geometry, material, placements.length)
      placements.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
      mesh.receiveShadow = true
      mesh.raycast = () => {}
      return mesh
    })
  }, [nodes])
  return <>{batches.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}</>
}
