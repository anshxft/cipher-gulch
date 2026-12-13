import { lightModel } from './staticLight'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { SILVER_LIFT, silverDetailVisible, silverPlots } from './silver'
import { renderBudget } from '../scene/renderBudget'

const path = '/models/silver/'
const urls = silverPlots.map(({ model }) => path + model + '.glb')

if (urls.length) {
  useGLTF.preload(urls)
  useTexture.preload(path + 'surfaces.webp')
}

/** Static shells, distance-limited trim and storey-based furnishings.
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
    const parts: { node: THREE.Object3D; plot: (typeof silverPlots)[number] }[] = []
    silverPlots.forEach((plot, i) => {
      const building = models[i].scene.clone()
      building.position.set(plot.x, SILVER_LIFT, plot.z)
      building.rotation.y = (plot.turn * Math.PI) / 2
      root.add(building)
      building.updateMatrixWorld(true)
      for (const node of building.children) {
        const shell = node.name === 'Shell' || node.name === 'Signs'
        node.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return
          lightModel(child)
          child.material = material
          child.castShadow = shell
          child.receiveShadow = true
          if (!child.geometry.boundsTree) child.geometry.computeBoundsTree()
        })
        if (!shell) parts.push({ node, plot })
      }
    })
    // These local transforms never move. Parent updates and visibility still propagate.
    root.updateMatrixWorld(true)
    root.traverse(node => { node.matrixAutoUpdate = false })
    return { root, parts, material }
  }, [models, atlas])
  useEffect(() => () => block.material.dispose(), [block])
  useFrame(({ camera }) => {
    for (const { node, plot } of block.parts) {
      node.visible = silverDetailVisible(plot, node.name, camera.position, node.visible, renderBudget.drawDistance)
    }
  })
  return <primitive object={block.root} />
}
