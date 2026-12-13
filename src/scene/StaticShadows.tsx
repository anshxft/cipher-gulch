import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Object3D } from 'three'

// The world mounts inside Suspense. Bake after the instance matrices settle,
// before DrawDistance hides distant geometry. Re-bake if the world remounts.
export function StaticShadows() {
  const state = useRef<{ world?: Object3D; frames: number }>({ frames: 0 })
  const canvas = useThree(s => s.gl.domElement)
  useEffect(() => {
    const reset = () => { state.current.frames = 0 }
    canvas.addEventListener('webglcontextrestored', reset)
    return () => canvas.removeEventListener('webglcontextrestored', reset)
  }, [canvas])
  useFrame(({ gl, scene }) => {
    const s = state.current
    if (s.frames >= 2 && s.world?.parent) return
    gl.shadowMap.autoUpdate = false
    const world = scene.getObjectByName('world')
    if (world !== s.world) {
      s.world = world
      s.frames = 0
    }
    if (world && s.frames < 2) {
      gl.shadowMap.needsUpdate = true
      s.frames++
    }
  })
  return null
}
