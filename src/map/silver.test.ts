import { describe, expect, it, vi } from 'vitest'
import { buildNavGrid, findPath } from '../bots/navGrid'
import { leafPose } from '../game/doors'
import { overlaps } from './building'
import { silverDoors, silverPlots, silverSolids } from './silver'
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
