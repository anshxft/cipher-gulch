/**
 * Where there is a roof overhead, as a half-metre map of the town, so falling snow can stay outside at the cost of
 * one lookup a flake. Looks only: walls, colliders and the wind are untouched.
 */
import { FLOOR_H } from '../map/building'
import { depotRoofs } from '../map/compound'
import { silverPlots } from '../map/silver'
import { DISTRICT_BUILDINGS, PROCEDURAL_SHOPS, TOWN_BOUNDS } from '../map/town'

const CELL = 0.5
/** flakes are hidden below the ground, where nothing shows them */
const AWAY = -50

const cols = Math.ceil((TOWN_BOUNDS.maxX - TOWN_BOUNDS.minX) / CELL)
const rows = Math.ceil((TOWN_BOUNDS.maxZ - TOWN_BOUNDS.minZ) / CELL)
const heights = new Float32Array(cols * rows)

function cover(x0: number, x1: number, z0: number, z1: number, top: number) {
  for (let j = Math.max(0, Math.floor((z0 - TOWN_BOUNDS.minZ) / CELL)); j < Math.min(rows, Math.ceil((z1 - TOWN_BOUNDS.minZ) / CELL)); j += 1) {
    for (let i = Math.max(0, Math.floor((x0 - TOWN_BOUNDS.minX) / CELL)); i < Math.min(cols, Math.ceil((x1 - TOWN_BOUNDS.minX) / CELL)); i += 1) {
      heights[j * cols + i] = Math.max(heights[j * cols + i], top)
    }
  }
}

for (const d of [...silverPlots, ...PROCEDURAL_SHOPS.map((b) => b.def), ...DISTRICT_BUILDINGS]) {
  cover(d.x - d.w / 2, d.x + d.w / 2, d.z - d.d / 2, d.z + d.d / 2, 'height' in d ? d.height : d.floors * FLOOR_H)
}
for (const r of depotRoofs()) cover(r.x0, r.x1, r.z0, r.z1, r.top)

/** Height of the roof over (x, z); 0 under open sky. */
export function roofHeight(x: number, z: number): number {
  const i = Math.floor((x - TOWN_BOUNDS.minX) / CELL)
  const j = Math.floor((z - TOWN_BOUNDS.minZ) / CELL)
  return i < 0 || j < 0 || i >= cols || j >= rows ? 0 : heights[j * cols + i]
}

/** Copies the simulated flakes (x, y, z each) into the drawn ones, putting those under a roof out of sight. */
export function hideUnderRoofs(sim: Float32Array, draw: Float32Array, count: number): void {
  for (let i = 0; i < count * 3; i += 3) {
    draw[i] = sim[i]
    draw[i + 1] = sim[i + 1] < roofHeight(sim[i], sim[i + 2]) ? AWAY : sim[i + 1]
    draw[i + 2] = sim[i + 2]
  }
}
