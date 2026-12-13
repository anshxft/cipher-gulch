import { describe, expect, it } from 'vitest'
import { DEPOT, depotRoofs } from '../map/compound'
import { hideUnderRoofs, roofHeight } from './roofs'

const depot = (du: number, dv: number) => [DEPOT.x - DEPOT.w / 2 + du, DEPOT.z - DEPOT.d / 2 + dv] as const

describe('falling snow stays outside', () => {
  it('knows the hotel has a roof and the street in front of it has none', () => {
    expect(roofHeight(0, -50)).toBeGreaterThan(10)
    expect(roofHeight(0, 0)).toBe(0)
  })

  it('covers the Depot rooms but not its open site or the light well', () => {
    expect(depotRoofs().length).toBeGreaterThan(2)
    expect(roofHeight(...depot(26, 2))).toBeGreaterThan(2)
    expect(roofHeight(...depot(5, 4))).toBe(0)
    expect(roofHeight(...depot(15, 10.5))).toBe(0)
  })

  it('moves only the flakes under a roof out of sight, leaving the simulation alone', () => {
    const sim = new Float32Array([0, 2, -50, 0, 2, 0, 0, 40, -50])
    const draw = new Float32Array(9)
    hideUnderRoofs(sim, draw, 3)
    expect(draw[1]).toBeLessThan(0) // indoors: below the ground
    expect(draw.slice(3)).toEqual(sim.slice(3)) // the street, and above the roof
    expect(sim[1]).toBe(2)
  })
})
