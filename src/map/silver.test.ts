import { describe, expect, it, vi } from 'vitest'
import { buildNavGrid, findPath } from '../bots/navGrid'
import { leafPose } from '../game/doors'
import { overlaps } from './building'
import { silverDetailVisible, silverDoors, silverPlots, silverSolids, SILVER_LIFT } from './silver'
import { LANDMARKS, PROCEDURAL_SHOPS, TOWN_BOUNDS, TOWN_SOLIDS } from './town'

describe('Silver Creek', () => {
  it('replaces the church and only the four northern shop plots', () => {
    expect(LANDMARKS.buildings).toHaveLength(0)
    expect(PROCEDURAL_SHOPS.map((b) => b.name)).toEqual(['BANK', 'STABLE', 'BARBER', 'TELEGRAPH'])
    expect(silverPlots.map((p) => p.model)).toEqual(['Strater', 'Garnet', 'Willow', 'Cedar', 'Ashford'])
  })
  it('keeps all 62 door openings clear in the imported collision volumes', () => {
    expect(silverDoors).toHaveLength(62)
    for (const d of silverDoors) {
      expect(d.w).toBeGreaterThan(0.9)
      expect(d.h).toBe(2.4)
      const pos = leafPose(d, 0).pos
      expect(
        silverSolids.find((s) => overlaps(s, { pos, size: [0.7, 1.8, 0.7] })),
        pos.join(),
      ).toBeUndefined()
    }
  })
  it('has a walkable route from Main Street through each entrance', () => {
    const grid = buildNavGrid(TOWN_SOLIDS, TOWN_BOUNDS)
    for (const { x, z, turn, model } of silverPlots) {
      expect(findPath(grid, [0, -30], [x + turn, z]), model).not.toBeNull()
    }
  })
  it('retains the church and eight shops on Dust Gulch', async () => {
    vi.resetModules()
    vi.doMock('./theme', () => ({ SNOW: false }))
    try {
      const town = await import('./town')
      expect(town.LANDMARKS.buildings).toHaveLength(1)
      expect(town.PROCEDURAL_SHOPS).toHaveLength(8)
      expect((await import('./silver')).silverSolids).toHaveLength(0)
    } finally {
      vi.doUnmock('./theme')
      vi.resetModules()
    }
  })
})

describe('snow interior visibility', () => {
  it('keeps the whole occupied floor visible from all corners, even on low quality', () => {
    for (const plot of silverPlots) {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          for (let y = 1.6; y < plot.height; y += 4) {
            const camera = { x: plot.x + (sx * plot.w) / 2, y, z: plot.z + (sz * plot.d) / 2 }
            const label = plot.model === 'Strater' ? 'Inside_0' + Math.floor(y / 4) + '_Room_12_1' : 'Inside_04_Interior'
            expect(silverDetailVisible(plot, label, camera, false, 100)).toBe(true)
          }
        }
    }
  })
  it('keeps the staircase visible and avoids toggling at the exterior cutoff', () => {
    const hotel = silverPlots[0]
    const camera = { x: 0, y: 13.6, z: -50 }
    expect(silverDetailVisible(hotel, 'Inside_00_Vestibule', camera, false, 100)).toBe(true)
    expect(silverDetailVisible(hotel, 'Inside_00_Reception', camera, true, 100)).toBe(false)
    camera.z = -19
    expect(silverDetailVisible(hotel, 'Trim', camera, true, 100)).toBe(true)
    expect(silverDetailVisible(hotel, 'Trim', camera, false, 100)).toBe(false)
  })
  it('closes the old attic opening and clears the ladder rails', () => {
    const occupied = (y: number) => silverSolids.some((s) => overlaps(s, { pos: [0.93, y, -51.74], size: [1.32, 0.06, 0.15] }))
    expect(occupied(15.9)).toBe(true)
    expect(occupied(14.3)).toBe(false)
  })
})

/** The road is drawn 1 cm above the ground and runs through the hotel; its floor was modelled at height 0. */
it('draws the floors of the western block above the street, so no snow or road shows indoors', () => {
  expect(SILVER_LIFT).toBeGreaterThan(0.01)
  expect(SILVER_LIFT).toBeLessThanOrEqual(0.03) // no higher than the plank floors of the other houses
})
