import { storefrontAtlas } from './storefront'
import { useFrame } from '@react-three/fiber'
import { LOW_QUALITY } from './materials'
import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { buildBuilding, FLOOR_H, type Solid } from './building'
import { DISTRICT_BUILDINGS, DISTRICT_NAMED, PROCEDURAL_SHOPS } from './town'
import { SNOW } from './theme'

if (SNOW && typeof window !== 'undefined') useGLTF.preload('/models/heritage.glb')

const paint = {
  Bank: '#8a5a44', Barber: '#829789', Exchange: '#788993',
  Post: '#905747', Barn: '#905747', Cabin: '#886d54',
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

// Local chimney tips match scripts/heritage.py. One transparent draw for all plumes.
function ChimneyMist() {
  const { points, ages } = useMemo(() => {
    const points: number[] = [], ages: number[] = []
    for (const [style, matrices] of transforms) {
      matrices.forEach((m, index) => {
        if (index % 3 !== 0) return
        const tip = new THREE.Vector3(style === 'Cabin' || style === 'Barn' ? -3 : 3, 3, -2).applyMatrix4(m)
        for (let i = 0; i < 9; i++) {
          points.push(...tip.toArray())
          ages.push(i / 9 + tip.x * .17)
        }
      })
    }
    return { points: new Float32Array(points), ages: new Float32Array(ages) }
  }, [])
  const uniforms = useMemo(() => ({ time: { value: 0 } }), [])
  useFrame(({ clock }) => { uniforms.time.value = clock.elapsedTime })
  return <points raycast={() => {}}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[points, 3]} />
      <bufferAttribute attach="attributes-age" args={[ages, 1]} />
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
      vertexShader={`
        uniform float time;
        attribute float age;
        varying float opacity;
        void main() {
          float f = fract(age + time * 0.17);
          vec3 p = position + vec3(f*f*3.5, f*3.8, f*(0.7 + 0.34*sin(time+age)));
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((280. + f*970.) / max(1.,-mv.z), 1., 96.);
          opacity = 0.135 * sin(f*3.14159) * (1.-smoothstep(38.,74.,-mv.z));
        }`}
      fragmentShader={`
        varying float opacity;
        void main() {
          float r = length(gl_PointCoord-.5);
          gl_FragColor = vec4(.33,.35,.37,opacity*(1.-smoothstep(.03,.5,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`} />
  </points>
}

export function Heritage() {
  const { nodes } = useGLTF('/models/heritage.glb')
  const batches = useMemo(() => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, map: storefrontAtlas() })
    return Array.from(transforms, ([style, placements]) => {
      const mesh = new THREE.InstancedMesh((nodes[style] as THREE.Mesh).geometry, material, placements.length)
      placements.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
      mesh.receiveShadow = true
      mesh.raycast = () => {}
      return mesh
    })
  }, [nodes])
  return <>{!LOW_QUALITY && <ChimneyMist />}{batches.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}</>
}
