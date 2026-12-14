import { expect, it } from 'vitest'
import { Camera, DirectionalLight, Mesh, Scene, Vector4 } from 'three'
import { drawEverything } from './drawEverything'

it.each([false, true])('restores visibility and camera layers after warmup (render throws %s)', (fail) => {
  const scene = new Scene()
  const camera = new Camera()
  camera.layers.set(3)
  const mesh = new Mesh()
  const light = new DirectionalLight()
  const fixed = new Mesh()
  fixed.frustumCulled = false
  scene.add(fixed)
  mesh.visible = light.visible = false
  scene.add(mesh, light)
  const initial = new Vector4(10, 20, 960, 540)
  const viewport = initial.clone()
  let drew = false
  const render = () => {
    drew = true
    expect(viewport.toArray()).toEqual([0, 0, 2, 2])
    expect(mesh.visible).toBe(true)
    expect(mesh.frustumCulled).toBe(false)
    expect(light.visible).toBe(false)
    expect(camera.layers.isEnabled(0)).toBe(true)
    if (fail) throw new Error('render failed')
  }
  const warm = () => drawEverything({
    render,
    getViewport: target => target.copy(viewport),
    setViewport: (x, y, w, h) => {
      if (typeof x === 'number') viewport.set(x, y!, w!, h!)
      else viewport.copy(x)
    },
  }, scene, camera)
  if (fail) expect(warm).toThrow('render failed')
  else warm()
  expect(viewport).toEqual(initial)
  expect(drew).toBe(true)
  expect(camera.layers.mask).toBe(8)
  expect(mesh.visible).toBe(false)
  expect(fixed.visible).toBe(true)
  expect(fixed.frustumCulled).toBe(false)
  expect(mesh.frustumCulled).toBe(true)
})
