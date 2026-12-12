import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DEFUSE_REACH } from './bombSquad'
import { getBombs } from './bombStore'

/**
 * The bomb: a strapped bundle of dynamite with a timer, wires and a burning fuse, inside a ring that shows where you can
 * defuse from, under a red signal column. Built from primitives and merged by colour so it stays a few draw calls.
 * No real lights: the glow is all flat additive or see-through geometry, which costs next to nothing.
 */
const RED = '#ff3b2f'
const SAFE = '#4dffa1'

type Place = { at?: [number, number, number]; turn?: [number, number, number] }
function placed(geometry: THREE.BufferGeometry, { at = [0, 0, 0], turn = [0, 0, 0] }: Place) {
  geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1)))
  return geometry
}
const merged = (parts: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  parts.forEach((p) => p.dispose())
  return out
}
const wire = (points: Array<[number, number, number]>) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 28, 0.012, 6)

// three sticks below, two resting on top, all lying along z
const STICKS: Array<[number, number]> = [[-0.17, 0.09], [0, 0.09], [0.17, 0.09], [-0.085, 0.235], [0.085, 0.235]]
const LENGTH = 0.66
const alongZ: [number, number, number] = [Math.PI / 2, 0, 0]

const sticks = merged(STICKS.map(([x, y]) => placed(new THREE.CylinderGeometry(0.083, 0.083, LENGTH, 14), { at: [x, y, 0], turn: alongZ })))
// crimped paper ends
const caps = merged(STICKS.flatMap(([x, y]) => [-1, 1].map((side) => placed(new THREE.CylinderGeometry(0.06, 0.07, 0.035, 14), { at: [x, y, side * (LENGTH / 2 + 0.014)], turn: alongZ }))))
// two leather straps and the plate the timer sits on
const straps = merged([
  ...[-0.2, 0.2].flatMap((z) => [
    placed(new THREE.BoxGeometry(0.53, 0.025, 0.07), { at: [0, 0.008, z] }),
    placed(new THREE.BoxGeometry(0.3, 0.025, 0.07), { at: [0, 0.325, z] }),
    ...[-1, 1].map((side) => placed(new THREE.BoxGeometry(0.025, 0.28, 0.07), { at: [side * 0.21, 0.19, z], turn: [0, 0, side * 0.62] })),
  ]),
  placed(new THREE.BoxGeometry(0.34, 0.075, 0.24), { at: [0, 0.37, 0] }),
])
const brass = merged([
  ...[-0.2, 0.2].map((z) => placed(new THREE.BoxGeometry(0.09, 0.02, 0.085), { at: [0, 0.344, z] })),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => placed(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8), { at: [x * 0.145, 0.417, z * 0.095] }))),
  placed(new THREE.CylinderGeometry(0.045, 0.05, 0.045, 14), { at: [0.12, 0.425, 0.07] }),
])
const redWire = merged([wire([[-0.13, 0.4, 0.06], [-0.3, 0.42, 0.2], [-0.2, 0.22, 0.4], [-0.085, 0.24, LENGTH / 2 + 0.03]])])
const yellowWire = merged([wire([[0.13, 0.4, -0.06], [0.32, 0.38, -0.16], [0.26, 0.14, -0.42], [0.17, 0.09, -LENGTH / 2 - 0.03]])])
const FUSE: Array<[number, number, number]> = [[0.085, 0.235, LENGTH / 2 + 0.03], [0.12, 0.33, 0.45], [0.27, 0.3, 0.46], [0.33, 0.45, 0.38]]
const cord = merged([wire(FUSE)])
const SPARK_AT = FUSE[FUSE.length - 1]

/** A canvas drawn once, or again whenever its words change. */
function useCanvasTexture(width: number, height: number) {
  const made = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return { g: canvas.getContext('2d'), texture }
  }, [width, height])
  useEffect(() => () => made.texture.dispose(), [made])
  return made
}

function beamMaterial(strength: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(RED) }, strength: { value: strength } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vView; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vView = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'uniform float time; uniform float strength; uniform vec3 color; varying vec2 vUv; varying vec3 vN; varying vec3 vView;' +
      ' void main(){ float facing = abs(dot(normalize(vN), normalize(vView)));' + // soft edges: clear at the silhouette
      ' float fade = smoothstep(0.0, 0.1, vUv.y) * pow(1.0 - vUv.y, 1.3);' +
      ' float rings = 0.65 + 0.35 * smoothstep(0.55, 1.0, sin((vUv.y * 9.0 - time * 1.4) * 6.2832));' +
      ' gl_FragColor = vec4(color, strength * fade * rings * pow(facing, 1.6)); }',
  })
}

function Signal() {
  const core = useMemo(() => beamMaterial(1), [])
  const halo = useMemo(() => beamMaterial(0.45), [])
  useEffect(() => () => [core, halo].forEach((m) => m.dispose()), [core, halo])
  useFrame(({ clock }) => {
    core.uniforms.time.value = clock.elapsedTime
    halo.uniforms.time.value = clock.elapsedTime
  })
  // starts above head height, so it marks the spot from across town without blinding whoever is defusing
  return (
    <group position={[0, 13.4, 0]}>
      <mesh material={core}>
        <cylinderGeometry args={[0.16, 0.16, 22, 20, 1, true]} />
      </mesh>
      <mesh material={halo}>
        <cylinderGeometry args={[0.55, 0.7, 22, 24, 1, true]} />
      </mesh>
    </group>
  )
}

export function BombModel() {
  const label = useCanvasTexture(256, 64)
  const screen = useCanvasTexture(128, 64)
  const lamp = useRef<THREE.MeshBasicMaterial>(null)
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  const pulse = useRef<THREE.Mesh>(null)
  const sparks = useRef<THREE.Group>(null)
  const shown = useRef(-1)

  useEffect(() => {
    const { g, texture } = label
    if (!g) return
    g.fillStyle = '#e8d9b0'
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = '#7a1710'
    g.fillRect(0, 0, 256, 7)
    g.fillRect(0, 57, 256, 7)
    g.font = '800 40px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('DANGER  TNT', 128, 33)
    texture.needsUpdate = true
  }, [label])

  useFrame(({ clock }) => {
    const { live, progress } = getBombs()
    const t = clock.elapsedTime
    const left = Math.max(0, Math.ceil(live?.fuse ?? 0))
    const defusing = progress > 0
    const { g, texture } = screen
    // drawn only when the number changes: once a second
    const key = defusing ? -left - 2 : left
    if (g && key !== shown.current) {
      shown.current = key
      g.fillStyle = '#0b0d0c'
      g.fillRect(0, 0, 128, 64)
      g.fillStyle = defusing ? SAFE : RED
      g.font = '800 46px monospace'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(`${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`, 64, 35)
      texture.needsUpdate = true
    }
    // blinks faster as the fuse runs down
    const speed = left > 30 ? 5 : left > 10 ? 10 : 20
    const colour = defusing ? SAFE : RED
    lamp.current?.color.set(Math.sin(t * speed) > 0 ? colour : '#2a0806')
    if (ring.current) {
      ring.current.color.set(colour)
      ring.current.opacity = 0.5 + 0.25 * Math.sin(t * 3)
    }
    if (pulse.current) {
      const k = (t * 0.8) % 1
      pulse.current.scale.setScalar(0.25 + k * 0.75)
      const material = pulse.current.material as THREE.MeshBasicMaterial
      material.color.set(colour)
      material.opacity = 0.45 * (1 - k)
    }
    sparks.current?.children.forEach((spark, i) => {
      const life = (t * 3.2 + i / 7) % 1
      const turn = i * 2.4
      spark.position.set(Math.cos(turn) * life * 0.16, life * 0.22 - life * life * 0.16, Math.sin(turn) * life * 0.16)
      spark.scale.setScalar((1 - life) * (i === 0 ? 1.8 : 1))
    })
  })

  return (
    <group>
      <group scale={1.25}>
        <mesh geometry={sticks}>
          <meshStandardMaterial color="#b02a1e" roughness={0.55} />
        </mesh>
        <mesh geometry={caps}>
          <meshStandardMaterial color="#c9b48a" roughness={0.85} />
        </mesh>
        <mesh geometry={straps}>
          <meshStandardMaterial color="#1f1a16" roughness={0.7} />
        </mesh>
        <mesh geometry={brass}>
          <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.8} />
        </mesh>
        <mesh geometry={redWire}>
          <meshStandardMaterial color="#d6261b" roughness={0.4} />
        </mesh>
        <mesh geometry={yellowWire}>
          <meshStandardMaterial color="#e8b90f" roughness={0.4} />
        </mesh>
        <mesh geometry={cord}>
          <meshStandardMaterial color="#6b5a3e" roughness={1} />
        </mesh>
        {/* paper labels down both outer sticks */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.2545, 0.09, 0]} rotation-y={(side * Math.PI) / 2}>
            <planeGeometry args={[0.3, 0.075]} />
            <meshBasicMaterial map={label.texture} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[-0.02, 0.409, -0.02]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.22, 0.11]} />
          <meshBasicMaterial map={screen.texture} toneMapped={false} />
        </mesh>
        <mesh position={[0.12, 0.47, 0.07]}>
          <sphereGeometry args={[0.033, 12, 10]} />
          <meshBasicMaterial ref={lamp} color={RED} toneMapped={false} />
        </mesh>
        <group ref={sparks} position={SPARK_AT}>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.016, 6, 5]} />
              <meshBasicMaterial color={i === 0 ? '#fff3c4' : '#ffb030'} blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
      {/* stand inside the ring to defuse */}
      <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[DEFUSE_REACH - 0.09, DEFUSE_REACH, 56]} />
        <meshBasicMaterial ref={ring} color={RED} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={pulse} position={[0, 0.035, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[DEFUSE_REACH * 0.86, DEFUSE_REACH * 0.92, 48]} />
        <meshBasicMaterial color={RED} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <Signal />
    </group>
  )
}
