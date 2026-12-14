import { drawEverything } from './drawEverything'
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { reportStage } from './loading'
import { markWorldReady } from './worldReady'

// by this frame the static shadow map is baked and DrawDistance has built its low-detail copies
const FULL_DRAW_FRAME = 8

/** Lives inside the Suspense boundary: mounts only when every model and texture has loaded. */
export function WorldWarmup({ onMounted, low }: { low: boolean; onMounted: (ready: boolean) => void }) {
  const gl = useThree(s => s.gl)
  const scene = useThree(s => s.scene)
  const camera = useThree(s => s.camera)
  // DrawDistance builds on frame four. Low has no post chain to settle.
  const uploadFrame = low ? 5 : FULL_DRAW_FRAME
  const frames = useRef(-1)
  useEffect(() => {
    reportStage('Compiling shaders')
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
    if (frames.current < 0 || frames.current >= uploadFrame + 2) return
    frames.current += 1
    if (frames.current === 1) reportStage('Preparing lighting')
    if (frames.current === 3) reportStage('Preparing terrain detail')
    if (frames.current === uploadFrame - 1) reportStage('Uploading to GPU')
    if (frames.current === uploadFrame) drawEverything(gl, scene, camera)
    if (frames.current === uploadFrame + 1) reportStage('Finishing scene')
    if (frames.current === uploadFrame + 2) markWorldReady()
  })
  return null
}
