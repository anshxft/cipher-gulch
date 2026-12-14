import { expect, it } from 'vitest'
import * as THREE from 'three'
import { dressSnow } from './snowGround'

it('keeps street lighting on snow independent of camera movement', () => {
  const mat = new THREE.MeshStandardMaterial()
  const tex = new THREE.DataTexture()
  dressSnow(mat, tex, tex)
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} }
  mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as THREE.WebGLRenderer)
  const emission = shader.fragmentShader.split('#include <emissivemap_fragment>')[1].split('#include')[0]
  expect(emission).toContain('baked.g')
  expect(emission).not.toContain('vViewPosition')
})
