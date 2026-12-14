import { describe, expect, test } from 'vitest'
import { MOVE } from './movement'
import { landKick, stepSpring, type Spring } from './landing'

function peakAndRest(kick: number, dt: number) {
  let s: Spring = { x: 0, v: kick }
  let peak = 0
  for (let t = 0; t < 1; t += dt) {
    s = stepSpring(s, dt)
    peak = Math.max(peak, s.x)
  }
  return { peak, rest: Math.abs(s.x) }
}

describe('landing dip', () => {
  test('ignores steps, kerbs and slopes', () => {
    expect(landKick(2, 0.5)).toBe(0)
    expect(landKick(7, 0.1)).toBe(0)
  })

  test('a jump landing dips a few centimetres and settles', () => {
    const { peak, rest } = peakAndRest(landKick(MOVE.jumpSpeed, 0.7), 1 / 60)
    expect(peak).toBeGreaterThan(0.04)
    expect(peak).toBeLessThan(0.09)
    expect(rest).toBeLessThan(0.002)
  })

  test('a long fall is capped', () => {
    expect(landKick(40, 3)).toBe(landKick(20, 2))
  })

  test('stays bounded on a slow frame', () => {
    const { peak, rest } = peakAndRest(landKick(40, 3), 0.25)
    expect(peak).toBeLessThan(0.1)
    expect(rest).toBeLessThan(0.002)
  })
})
