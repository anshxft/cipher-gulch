import { expect, it } from 'vitest'
import { assetPercent } from './loading'

it('keeps progress monotonic across late batches and reserves GPU warm-up', () => {
  let pct = assetPercent(0, 0, 0)
  expect(pct).toBe(5)
  for (const [loaded, total] of [[20,20], [20,140], [100,140], [180,180], [480,480]]) {
    const next = assetPercent(pct, loaded, total)
    expect(next).toBeGreaterThanOrEqual(pct)
    expect(next).toBeLessThan(76)
    pct = next
  }
})
