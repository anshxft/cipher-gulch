import { expect, it } from 'vitest'
import { weatherMotion } from './weatherMotion'

it('matches both original weather curves across all Ultra particles, including after time jumps', () => {
  const motion = weatherMotion(1850)
  let error = 0
  for (const t of [0, 0.016, 1, 123.456, 7200, 0]) {
    motion.update(t)
    for (let i = 0; i < 1850; i++) {
      error = Math.max(error, Math.abs(motion.sway(i) - Math.sin(t * 0.7 + i * 0.13)),
        Math.abs(motion.lift(i) - Math.sin(t * 1.3 + i)))
    }
  }
  expect(error).toBeLessThan(1e-10)
})
