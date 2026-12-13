import { drawEverything } from './drawEverything'
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { markWorldReady } from './worldReady'

// by this frame the static shadow map is baked and DrawDistance has built its low-detail copies
const FULL_DRAW_FRAME = 8
const READY_FRAME = FULL_DRAW_FRAME + 2

/** Lives inside the Suspense boundary: mounts only when every model and texture has loaded. */
export function WorldWarmup({ onMounted }: { onMounted: (ready: boolean) => void }) {
  const { gl, scene, camera } = useThree()
  const frames = useRef(-1)
  useEffect(() => {
    // compile every material now, instead of hitching on the first frames of play
    // with the renderer's own tone mapping even where the post chain switches it off: the scope draws that way
    const toneMapping = gl.toneMapping
    gl.toneMapping = THREE.CustomToneMapping
    try {
      gl.compile(scene, camera)
    } finally {
      gl.toneMapping = toneMapping
    }
    frames.current = 0
    onMounted(true)
  }, [gl, scene, camera, onMounted])
  useFrame(() => {
    if (frames.current < 0) return
    frames.current += 1
    if (frames.current === FULL_DRAW_FRAME) drawEverything(gl, scene, camera)
    if (frames.current === READY_FRAME) markWorldReady()
  })
  return null
}
