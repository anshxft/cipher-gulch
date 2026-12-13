import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { SurfaceLoader } from './SurfaceLoader'
import { indirect, lightInstances } from './staticLight'
import { groundLight } from './groundLight'
import { townDetail } from './detail'

afterEach(() => { vi.restoreAllMocks() })

it('falls back to the matching JPG without native sRGB S3TC support', () => {
  const texture = new THREE.TextureLoader()
  const request = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture() as ReturnType<typeof texture.load>)
  const loader = new SurfaceLoader()
  loader.setup({ extensions: { has: () => false } } as unknown as THREE.WebGLRenderer)
  loader.load('/textures/snow_diff.ktx2', () => {})
  expect(request.mock.calls[0][0]).toBe('/textures/snow_diff.jpg')
})

it('reuses the light bake and separates building shade from lamp spill', () => {
  const light = groundLight()
  expect(light).toBe(groundLight())
  const data = light.image.data as Uint8Array
  expect(data.some((v,i) => i % 2 === 0 && v > 180)).toBe(true)
  expect(data.some((v,i) => i % 2 === 1 && v > 180)).toBe(true)
  const color = indirect(...townDetail().lamps[0], new THREE.Color())
  expect(color.r).toBeGreaterThan(color.b)
  expect(indirect(0,100,0,color).toArray()).toEqual([1,1,1])
})

it('bakes static instance colors only once and preserves custom tints', () => {
  const root = new THREE.Group()
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),1)
  root.add(mesh)
  lightInstances(root)
  expect(mesh.instanceColor).toBeTruthy()
  mesh.setColorAt(0, new THREE.Color(1,0,0))
  lightInstances(root)
  const c = new THREE.Color()
  mesh.getColorAt(0,c)
  expect(c.toArray()).toEqual([1,0,0])
})
