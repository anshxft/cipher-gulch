import { telegraphPrint } from './telegraphPrint'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// A pinned top hem and free lower edge. Local +Z faces the street.
const mounts = [[-7.62, 2.05, 7.5, Math.PI / 2], [7.62, 2.05, 27.5, -Math.PI / 2]]
export function WinterFlags() {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 768
    const c = canvas.getContext('2d')!
    c.scale(2, 2)
    telegraphPrint(c)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => map.dispose(), [map])
  const frame = useMemo(() => {
    const parts = [-.38, .38].map(x => new THREE.BoxGeometry(.045, .045, .3).translate(x, .65, -.14))
    parts.push(new THREE.BoxGeometry(1.02, .05, .055).translate(0, .65, 0))
    const geometry = mergeGeometries(parts)
    parts.forEach(part => part.dispose())
    return geometry
  }, [])
  useEffect(() => () => frame.dispose(), [frame])
  const cloth = useMemo(() => new THREE.PlaneGeometry(.86, 1.29, 12, 8), [])
  useEffect(() => () => cloth.dispose(), [cloth])
  useFrame(({ clock }) => {
    const g = cloth
    const p = g.attributes.position
    const t = clock.elapsedTime
    // The wind offset is identical across each horizontal row.
    let sway = 0
    for (let i = 0; i < p.count; i++) {
      const v = 1 - g.attributes.uv.getY(i)
      if (i % (g.parameters.widthSegments + 1) === 0) sway = .055 * Math.sin(t * 1.6 - v * 4)
      const fold = Math.sin(p.getX(i) * 11 + v * 3 - t * 2)
      p.setZ(i, v * (.06 * fold + sway))
      p.setY(i, .645 - v * 1.29 + v * v * .018 * fold)
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  })
  return <>{mounts.map(([x,y,z,yaw]) => <group key={x} position={[x,y,z]} rotation-y={yaw}>
    <mesh geometry={frame} raycast={() => {}}><meshStandardMaterial color="#503923" /></mesh>
    <mesh geometry={cloth} raycast={() => {}}>
      <meshLambertMaterial map={map} />
    </mesh>
  </group>)}</>
}
