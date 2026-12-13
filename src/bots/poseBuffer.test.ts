import { Bone } from 'three'
import { expect, it } from 'vitest'
import { poseBuffer } from './poseBuffer'

it('does not accumulate turns across 600 stationary frames or overwrite a new pose', () => {
  const spine = new Bone()
  const buffer = poseBuffer([spine, undefined])
  for (let frame = 0; frame < 600; frame++) {
    buffer.restore()
    if (frame === 300) spine.rotation.y = 0.2
    buffer.capture()
    spine.rotateY(0.35)
    expect(spine.rotation.y).toBeCloseTo(frame < 300 ? 0.35 : 0.55)
  }
  buffer.restore()
  expect(spine.rotation.y).toBeCloseTo(0.2)
})
