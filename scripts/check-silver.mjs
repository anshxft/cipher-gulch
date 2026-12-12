// Run after packing. Test the shipped GLBs with all distance-limited groups hidden.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh'

const layout = JSON.parse(readFileSync('src/map/silver.json', 'utf8'))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for (const [model, { boxes }] of Object.entries(layout)) {
  const data = readFileSync((process.argv[2] || 'public/models/silver') + '/' + model + '.glb')
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  scene.updateMatrixWorld(true)
  const shell = scene.getObjectByName('Shell')
  assert(shell)
  shell.traverse((o) => {
    if (!o.isMesh) return
    computeBoundsTree.call(o.geometry)
    o.raycast = acceleratedRaycast
  })
  const ray = new Raycaster()
  ray.firstHitOnly = true
  let checks = 0
  const missing = []
  for (const [x, y, z, w, h, d] of boxes) {
    // Partition panels and door headers have a 147–160 mm core.
    const thickness = Math.min(w, d)
    if (thickness < 0.146 || thickness > 0.161 || h < 0.8) continue
    for (const side of [-1, 1]) {
      const dir = new Vector3(w < d ? side : 0, 0, w < d ? 0 : side)
      const from = new Vector3(x, y, z).addScaledVector(dir, -0.25)
      ray.set(from, dir)
      ray.far = 0.23
      if (!ray.intersectObject(shell).length) missing.push([x, y, z, side])
      checks++
    }
  }
  console.log(model, checks, 'wall probes, gaps:', missing.length, missing.slice(0, 3))
  if (missing.length || !checks) process.exitCode = 1
}
