import { expect, it } from 'vitest'
import { FLOOR_H, overlaps, stairZone, type Vec3 } from './building'
import { jail } from './jail'
import { DISTRICT_NAMED } from './town'
import { townDetail } from './detail'

const { def } = DISTRICT_NAMED.find(shop => shop.name === 'JAIL')!
const room = jail(def)

it('installs both cell rows and leaves the stair and through route open', () => {
  const detail = townDetail()
  for (const s of room.solids) {
    expect(detail.solids.some(t => t.pos.join() === s.pos.join() && t.size.join() === s.size.join())).toBe(true)
    expect(overlaps(s, stairZone(def)!)).toBe(false)
  }
  const clear = (pos: Vec3, size: Vec3) => expect(room.solids.some(s => overlaps(s, { pos, size }))).toBe(false)
  clear([def.x + 2, 1, def.z - 4.4], [1.4, 1.8, 2.6])
  for (let floor = 0; floor < def.floors; floor++) {
    const y = floor * FLOOR_H + 1
    clear([def.x, y, def.z], [1.4, 1.8, 11])
    for (const z of [-2.35, .65]) clear([def.x + 2, y, def.z + z], [3, 1.8, .94])
    expect(room.solids.filter(s => s.size[1] === 3 && Math.abs(s.pos[1] - y) < 1)).toHaveLength(5)
  }
})
