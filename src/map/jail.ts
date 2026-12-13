import { FLOOR_H, WALL_T, type BuildingDef, type Solid, type Vec3 } from './building'

// East cell row leaves the west staircase, central aisle and both end doors clear.
// One collider per grille, independent of the number of visible iron rods.
export function jail(def: BuildingDef) {
  const boxes: Solid[] = []
  const solids: Solid[] = []
  const lamps: Vec3[] = []
  const iron = '#3a3632', wood = '#7a6248', brass = '#b48a3c'
  const east = def.w / 2 - WALL_T
  const aisle = east - 3
  for (let level = 0; level < def.floors; level++) {
    const base = level * FLOOR_H
    const part = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): Solid =>
      ({ pos: [def.x + x, base + y, def.z + z], size: [w, h, d], color })
    const add = (s: Solid) => boxes.push(s)
    const furniture = (s: Solid) => { add(s); solids.push(s) }
    function grille(x: number, z: number, length: number, alongX: boolean) {
      const rail = (y: number, h: number) => part(x, y, z, alongX ? length : .1, h, alongX ? .1 : length, iron)
      solids.push(rail(1.5, 3))
      for (const y of [.12, 1, 2.25, 2.92]) add(rail(y, .09))
      const n = Math.ceil(length / .21)
      for (let i = 0; i <= n; i++) {
        const offset = length * (i / n - .5)
        const width = i === 0 || i === n ? .095 : .041
        add(part(x + (alongX ? offset : 0), 1.5, z + (alongX ? 0 : offset), width, 2.91, width, iron))
      }
    }
    for (const z of [-3, 0, 3]) grille(east - 1.5, z, 3, true)
    for (const z of [-1.5, 1.5]) {
      // Open entries face the central aisle.
      grille(aisle, z + .65, 1.7, false)
      add(part(aisle, 2.65, z - .85, .13, .7, 1.3, wood))
      add(part(aisle - .08, 1, z - .05, .08, .28, .18, brass))
      furniture(part(east - .54, .25, z, .88, .46, 2, wood))
      add(part(east - .54, .54, z, .84, .12, 1.96, '#a39c81'))
      add(part(east - .54, .66, z - .68, .62, .12, .4, '#d8d0c0'))
    }
    if (!level) {
      furniture(part(-1.85, .47, 3.65, 1.85, .9, .74, wood))
      add(part(-1.85, .97, 3.65, 2, .1, .86, '#8a6a44'))
      add(part(-1.7, 1.06, 3.65, .52, .08, .37, '#d8d0c0'))
      lamps.push([def.x - 2.5, 1.03, def.z + 3.65])
    } else {
      furniture(part(-1.8, .26, 0, .55, .49, 2.5, wood))
    }
    for (const z of [-2, 2]) lamps.push([def.x, base + 2.48, def.z + z])
  }
  return { boxes, solids, lamps }
}
