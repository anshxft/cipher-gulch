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
