import * as THREE from 'three'

/**
 * Draws every object once, hidden or behind the camera included, so its geometry and textures reach the GPU behind the
 * loading screen. Otherwise they upload as the match starts and first look around, at a few frames a second.
 */
export function drawEverything(gl: Pick<THREE.WebGLRenderer, 'render' | 'getViewport' | 'setViewport'>, scene: THREE.Scene, camera: THREE.Camera) {
  const viewport = gl.getViewport(new THREE.Vector4())
  const hidden: THREE.Object3D[] = []
  const culled: THREE.Object3D[] = []
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) return // a different light count would compile every shader again
    if (!o.visible) {
      hidden.push(o)
      o.visible = true
    }
    if (o.frustumCulled) {
      culled.push(o)
      o.frustumCulled = false
    }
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
    for (const o of hidden) o.visible = false
    for (const o of culled) o.frustumCulled = true
  }
}
