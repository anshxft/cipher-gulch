import { describe, expect, it } from 'vitest'
import { MAX_STEP, offsetAt, planHand, type PlanInput } from './handPlan'
import type { Vec3 } from './reloadPose'

const run = (input: PlanInput): Vec3[] => {
  const job = planHand(input)
  let next = job.next()
  while (!next.done) next = job.next()
  return next.value
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const SAMPLES = 41
const free: PlanInput = { samples: SAMPLES, blocked: () => false, pinned: () => false, grabs: [] }

describe('planHand', () => {
  it('leaves a path with nothing in the way alone', () => {
    expect(run(free).every((o) => dist(o, [0, 0, 0]) === 0)).toBe(true)
  })

  it('goes round an obstacle without ever jumping, even when one way out is shut', () => {
    // in the middle of the path the hand must be 4 cm off it, and going down is shut as well
    const blocked = (i: number, o: Vec3) => i >= 15 && i <= 25 && (dist(o, [0, 0, 0]) < 0.038 || o[1] < -0.001)
    const path = run({ ...free, blocked })
    path.forEach((o, i) => {
      expect(blocked(i, o), `sample ${i}`).toBe(false)
      if (i > 0) expect(dist(o, path[i - 1]), `step into ${i}`).toBeLessThanOrEqual(MAX_STEP + 1e-9)
    })
  })

  it('keeps a pinned hand on its grip', () => {
    const path = run({ ...free, blocked: (i) => i === 20, pinned: (i) => i < 5 })
    expect(path.slice(0, 5).every((o) => dist(o, [0, 0, 0]) === 0)).toBe(true)
  })

  it('leaves a part it is taking hold of only along the part (up or down)', () => {
    const blocked = (i: number, o: Vec3) => i === 20 && dist(o, [0, 0, 0]) < 0.02
    const [x, , z] = run({ ...free, blocked, grabs: [0.5] })[20]
    expect(Math.hypot(x, z)).toBe(0)
  })

  it('reads between its samples', () => {
    const path: Vec3[] = [[0, 0, 0], [0, -0.02, 0], [0, 0, 0]]
    expect(offsetAt(path, 0.25)[1]).toBeCloseTo(-0.01)
    expect(offsetAt(path, 1)[1]).toBe(0)
  })
})

it('eases through turns without overshooting or drifting off pinned poses', () => {
  const path: Vec3[] = [[0,0,0], [0,0,0], [-.01,.02,0], [-.03,.01,0], [0,0,0]]
  path.forEach((pose, i) => expect(offsetAt(path, i / 4)).toEqual(pose))
  for (let i = 0; i < 400; i++) {
    const a = path[Math.floor(i / 100)]
    const b = path[Math.floor(i / 100) + 1]
    offsetAt(path, i / 400).forEach((v, k) => {
      expect(v).toBeGreaterThanOrEqual(Math.min(a[k], b[k]) - 1e-10)
      expect(v).toBeLessThanOrEqual(Math.max(a[k], b[k]) + 1e-10)
    })
  }
  expect(Math.abs(offsetAt(path, .501)[1] - .02)).toBeLessThan(.00001)
})
