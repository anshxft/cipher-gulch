import { expect, it } from 'vitest'
import { BoxGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { hits } from './handRig'

it('detects contact at the wrist even when the segment points away from the mesh', () => {
  const box = new MeshBVH(new BoxGeometry(1, 1, 1))
  const probes = [{ a: new Vector3(.505, 0, 0), b: new Vector3(.6, 0, 0), r: .01 }]
  expect(hits(probes, box, null, 1, [], 1, true)).toBe(1)
  probes[0].a.x = .52
  expect(hits(probes, box, null, 1, [], 1, true)).toBe(0)
})
