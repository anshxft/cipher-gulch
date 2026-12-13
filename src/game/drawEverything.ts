import * as THREE from 'three'

/**
 * Draws every object once, hidden or behind the camera included, so its geometry and textures reach the GPU behind the
 * loading screen. Otherwise they upload as the match starts and first look around, at a few frames a second.
 */
export function drawEverything(gl: Pick<THREE.WebGLRenderer, 'render' | 'getViewport' | 'setViewport'>, scene: THREE.Scene, camera: THREE.Camera) {
  const viewport = gl.getViewport(new THREE.Vector4())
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
    // Upload and compile all objects, without shading the whole display for this hidden pass.
    gl.setViewport(0, 0, 2, 2)
    gl.render(scene, camera)
  } finally {
    gl.setViewport(viewport)
    camera.layers.mask = mask
    undo.forEach((f) => f())
  }
}
