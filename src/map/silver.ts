import layout from './silver.json'
import { HIDDEN, type Solid, type Vec3 } from './building'
import type { DoorLeaf } from './detail'
import { SNOW } from './theme'

type Plot = {
  model: keyof typeof layout
  replaces: string
  x: number
  z: number
  turn: number
  w: number
  d: number
  height: number
}

// Bounds are in world metres. Front is local +Z. Moving the hotel 3 m down
// Main Street keeps the north-west corner outside the Boot Hill fence.
export const silverPlots: Plot[] = SNOW
  ? [
      { model: 'Strater', replaces: 'CHURCH', x: 0, z: -50, turn: 0, w: 30, d: 16, height: 16 },
      { model: 'Garnet', replaces: 'SALOON', x: -12.5, z: -30.75, turn: 1, w: 8, d: 8, height: 6.8 },
      { model: 'Willow', replaces: 'GENERAL STORE', x: -13, z: -11.75, turn: 1, w: 7.2, d: 10, height: 3.4 },
      { model: 'Cedar', replaces: 'SHERIFF', x: 13, z: -27.75, turn: -1, w: 7.2, d: 7.8, height: 3.4 },
      { model: 'Ashford', replaces: 'GRAND HOTEL', x: 14, z: -10.75, turn: -1, w: 8, d: 9, height: 6.8 },
    ]
  : []

/**
 * How far the drawn buildings are lifted. Their floors are modelled at height 0, under the street's layer (1 cm) that
 * runs through the hotel, so snow and road showed indoors. Looks only: the colliders stay where they are.
 */
export const SILVER_LIFT = 0.03

function world(p: Plot, x: number, y: number, z: number): Vec3 {
  return p.turn ? [p.x + z * p.turn, y, p.z - x * p.turn] : [p.x + x, y, p.z + z]
}

export const silverSolids: Solid[] = silverPlots.flatMap((p) =>
  layout[p.model].boxes.map(([x, y, z, w, h, d]): Solid => ({
    pos: world(p, x, y, z),
    size: p.turn ? [d, h, w] : [w, h, d],
    color: HIDDEN,
  })),
)

// Share the game's instanced doors and live colliders, never bake a closed leaf into the shell.
export const silverDoors: DoorLeaf[] = silverPlots.flatMap((p) =>
  layout[p.model].doors.map(([x, y, z, axis, width]): DoorLeaf => ({
    hinge: world(p, x, y + 1.2, z),
    shut: (p.turn * Math.PI) / 2 - (axis === 2 ? Math.PI / 2 : 0) + (width < 0 ? Math.PI : 0),
    swing: (92 * Math.PI) / 180,
    w: Math.abs(width),
    h: 2.4,
  })),
)

// Gate furnishings by the building and storey, never by the individual chair or room.
// The stairwell spans adjacent floors. Keep it visible during the whole climb.
export function silverDetailVisible(
  plot: Plot,
  label: string,
  camera: { x: number; y: number; z: number },
  wasVisible: boolean,
  drawDistance: number,
): boolean {
  const dx = Math.max(0, Math.abs(camera.x - plot.x) - plot.w / 2)
  const dz = Math.max(0, Math.abs(camera.z - plot.z) - plot.d / 2)
  const margin = wasVisible ? 3 : 0
  const reach = (label === 'Trim' ? (drawDistance > 100 ? 32 : 22) : 10) + margin
  if (dx * dx + dz * dz > reach * reach) return false
  if (plot.model !== 'Strater' || label === 'Trim' || label.endsWith('_Vestibule')) return true
  const floor = Number(label.slice(7, 9))
  if (!Number.isFinite(floor)) return true
  return Math.abs(camera.y - (floor * 4 + 2)) <= (wasVisible ? 3.8 : 3.3)
}
