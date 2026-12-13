import { expect, it } from 'vitest'
import { Camera, DirectionalLight, Mesh, Scene } from 'three'
import { drawEverything } from './drawEverything'

it.each([false, true])('restores visibility and camera layers after warmup (render throws %s)', (fail) => {
  const scene = new Scene()
  const camera = new Camera()
  camera.layers.set(3)
  const mesh = new Mesh()
  const light = new DirectionalLight()
  mesh.visible = light.visible = false
  scene.add(mesh, light)
  let drew = false
  const render = () => {
    drew = true
    expect(mesh.visible).toBe(true)
    expect(mesh.frustumCulled).toBe(false)
    expect(light.visible).toBe(false)
    expect(camera.layers.isEnabled(0)).toBe(true)
    if (fail) throw new Error('render failed')
  }
  const warm = () => drawEverything({ render }, scene, camera)
  if (fail) expect(warm).toThrow('render failed')
  else warm()
  expect(drew).toBe(true)
  expect(camera.layers.mask).toBe(8)
  expect(mesh.visible).toBe(false)
  expect(mesh.frustumCulled).toBe(true)
})
