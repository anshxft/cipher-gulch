import type * as THREE from 'three'

/**
 * Draws every object once, hidden or behind the camera included, so its geometry and textures reach the GPU behind the
 * loading screen. Otherwise they upload as the match starts and first look around, at a few frames a second.
 */
export function drawEverything(gl: Pick<THREE.WebGLRenderer, 'render'>, scene: THREE.Scene, camera: THREE.Camera) {
  const undo: Array<() => void> = []
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) return // a different light count would compile every shader again
    const { visible, frustumCulled } = o
    undo.push(() => Object.assign(o, { visible, frustumCulled }))
    o.visible = true
    o.frustumCulled = false
  })
  const mask = camera.layers.mask
  camera.layers.enableAll()
  try {
    gl.render(scene, camera)
  } finally {
    camera.layers.mask = mask
    undo.forEach((f) => f())
  }
}
