import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { silverPlots } from './silver'
import { renderBudget } from '../scene/renderBudget'

const path = '/models/silver/'
const urls = silverPlots.map(({ model }) => path + model + '.glb')

/** Static shells, distance-limited trim and independently culled rooms.
 * Change parent visibility so DrawDistance can still control the child mesh. */
export function SilverBlock() {
  const models = useGLTF(urls)
  const atlas = useTexture(path + 'surfaces.webp')
  const block = useMemo(() => {
    atlas.flipY = false
    atlas.colorSpace = THREE.SRGBColorSpace
    atlas.anisotropy = 2
    atlas.needsUpdate = true
    const material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true })
    const root = new THREE.Group()
    const parts: { node: THREE.Object3D; bounds: THREE.Box3; trim: boolean; shell: boolean }[] = []
    silverPlots.forEach((plot, i) => {
      const building = models[i].scene.clone()
      building.position.set(plot.x, 0, plot.z)
      building.rotation.y = (plot.turn * Math.PI) / 2
      root.add(building)
      building.updateMatrixWorld(true)
      for (const node of building.children) {
        const shell = node.name === 'Shell' || node.name === 'Signs'
        const trim = node.name === 'Trim'
        node.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return
          child.material = material
          child.castShadow = shell
          child.receiveShadow = true
          if (!child.geometry.boundsTree) child.geometry.computeBoundsTree()
        })
        parts.push({ node, bounds: new THREE.Box3().setFromObject(node), trim, shell })
      }
    })
    return { root, parts }
  }, [models, atlas])
  useFrame(({ camera }) => {
    const p = camera.position
    for (const { node, bounds, trim, shell } of block.parts) {
      if (shell) continue
      const dx = Math.max(0, bounds.min.x - p.x, p.x - bounds.max.x)
      const dz = Math.max(0, bounds.min.z - p.z, p.z - bounds.max.z)
      const dy = Math.max(0, bounds.min.y - p.y, p.y - bounds.max.y)
      const reach = trim ? (renderBudget.drawDistance > 100 ? 32 : 22) : 5
      node.visible = dx * dx + dz * dz + dy * dy < reach * reach && (trim || dy < 1.35)
    }
  })
  return <primitive object={block.root} />
}
