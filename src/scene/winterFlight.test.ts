import { expect, it } from 'vitest'
import { advanceClouds, flockIndices, writeFlock } from './winterFlight'

it('moves at the same speed across frame rates and limits resume jumps', () => {
  for (const fps of [20, 60, 144]) {
    let turn = .995
    for (let i = 0; i < fps * 10; i++) turn = advanceClouds(turn, 1/fps, .7, 0)
    expect(turn).toBeCloseTo(.01205, 8)
  }
  expect(advanceClouds(0,60,1.5,1)).toBeLessThan(.0003)
  expect(advanceClouds(0,.02,.7,1)).toBeGreaterThan(advanceClouds(0,.02,.7,0))
})

it('keeps all wing poses inside the shared culling sphere', () => {
  const p = new Float32Array(108)
  expect(Math.max(...flockIndices)).toBeLessThan(p.length / 3)
  let r = 0
  for (let frame = 0; frame < 3600; frame++) {
    writeFlock(p, frame / 60)
    for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i], p[i+1], p[i+2]-3))
  }
  expect(r).toBeLessThan(7)
})
