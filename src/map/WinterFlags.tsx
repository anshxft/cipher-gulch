import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// A pinned top hem and free lower edge. Local +Z faces the street.
const mounts = [[-7.62, 2.05, 7.5, Math.PI / 2], [7.62, 2.05, 27.5, -Math.PI / 2]]
export function WinterFlags() {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 384
    const c = canvas.getContext('2d')!
    c.fillStyle = '#ffcd1c'
    c.fillRect(0, 0, 256, 384)
    c.strokeStyle = c.fillStyle = '#231f17'
    c.lineWidth = 5
    c.strokeRect(13, 13, 230, 358)
    c.textAlign = 'center'
    c.font = 'bold 94px serif'
    c.fillText('✦', 128, 139)
    c.font = '900 66px sans-serif'
    c.fillText('ZAMA', 128, 226, 199)
    c.fillRect(43, 253, 170, 4)
    c.font = 'bold 22px Georgia, serif'
    c.fillText('CIPHER GULCH', 128, 308, 193)
    for (let x = 0; x < 256; x += 3) {
      c.fillStyle = 'rgba(54,33,12,.09)'
      c.fillRect(x, 0, 1, 384)
    }
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => map.dispose(), [map])
  const cloth = useMemo(() => new THREE.PlaneGeometry(.86, 1.29, 12, 8), [])
  useEffect(() => () => cloth.dispose(), [cloth])
  useFrame(({ clock }) => {
    const g = cloth
    const p = g.attributes.position
    const t = clock.elapsedTime
    for (let i = 0; i < p.count; i++) {
      const v = 1 - g.attributes.uv.getY(i)
      const fold = Math.sin(p.getX(i) * 11 + v * 3 - t * 2)
      p.setZ(i, v * (.06 * fold + .055 * Math.sin(t * 1.6 - v * 4)))
      p.setY(i, .645 - v * 1.29 + v * v * .018 * fold)
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  })
  return <>{mounts.map(([x,y,z,yaw]) => <group key={x} position={[x,y,z]} rotation-y={yaw}>
    {[-.38,.38].map(a => <mesh key={a} position={[a,.65,-.14]} raycast={() => {}}><boxGeometry args={[.045,.045,.3]} /><meshStandardMaterial color="#41352a" /></mesh>)}
    <mesh position={[0,.65,0]} raycast={() => {}}>
      <boxGeometry args={[1.02,.05,.055]} /><meshStandardMaterial color="#543621" />
    </mesh>
    <mesh geometry={cloth} raycast={() => {}}>
      <meshLambertMaterial map={map} />
    </mesh>
  </group>)}</>
}
