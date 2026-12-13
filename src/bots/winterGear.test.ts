import { Bone, Group, Mesh } from 'three'
import { expect, it } from 'vitest'
import { wearWinter } from './winterGear'

it('keeps winter goggles above the neck and the enemy band on the arm', () => {
  const root = new Group()
  const head = new Bone()
  head.name = 'Head'
  const arm = new Bone()
  arm.name = 'upperarm_l'
  const elbow = new Bone()
  elbow.name = 'lowerarm_l'
  elbow.position.y = -0.3
  arm.add(elbow)
  root.add(head, arm)
  wearWinter(root, true)
  expect(head.children).toHaveLength(2)
  for (const part of head.children) {
    const geometry = (part as Mesh).geometry
    geometry.computeBoundingBox()
    expect(geometry.boundingBox!.min.y).toBeGreaterThan(0)
  }
  expect(arm.children.some((part) => part instanceof Mesh)).toBe(true)
})
