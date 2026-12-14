import { expect, it } from 'vitest'
import { pickupGeometry } from './pickupArt'

for (const kind of ['armor','helmet','bandage','inhaler','medkit'] as const) {
  it(kind + ' rests at floor level in a single bounded mesh', () => {
    const g = pickupGeometry(kind)
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 5)
    expect(g.boundingSphere!.radius).toBeLessThan(.4)
    expect(g.attributes.position.count / 3).toBeLessThan(4000)
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
    expect(g.groups).toHaveLength(0)
    g.dispose()
  })
}

it('keeps fabric and trim inside their atlas tiles on both maps', () => {
  for (const kind of ['armor','helmet','bandage','inhaler','medkit'] as const) {
    const dry = pickupGeometry(kind)
    const snow = pickupGeometry(kind, true)
    expect(dry.attributes.position.array).toEqual(snow.attributes.position.array)
    expect(dry.attributes.color.array).not.toEqual(snow.attributes.color.array)
    const uv = snow.attributes.uv.array
    for (let i = 0; i < uv.length; i += 6) {
      for (let j = i; j < i+6; j++) {
        const tile = Math.floor(uv[j]*2)
        if (tile !== Math.floor(uv[i + j%2]*2) || tile < 0 || tile > 1) throw Error(kind + ' UV seam')
      }
    }
    dry.dispose()
    snow.dispose()
  }
})
