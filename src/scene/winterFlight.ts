// Integrate wind rather than multiplying elapsed time by a changing speed.
// One whole turn wraps seamlessly on the panorama's repeating horizontal axis.
export function advanceClouds(turn: number, dt: number, wind: number, gust: number) {
  return (turn + Math.min(dt, 0.1) * (0.00125 + 0.00065 * wind) * (1 + 0.32 * gust)) % 1
}

// Three distant crows. Local -Z points forward. All silhouettes share one buffer.
const flight = [[0,0,0],[-3.8,0.9,3.2],[2.7,-0.7,5.8]]
export const flockIndices: number[] = []
for (let i = 0; i < flight.length; i++) {
  const base = i * 12
  for (const j of [0,1,2, 1,3,2, 3,4,5, 1,6,7, 1,7,3, 6,8,7, 2,9,10, 2,10,3, 9,11,10]) {
    flockIndices.push(base + j)
  }
}

export function writeFlock(p: Float32Array, t: number) {
  for (let i = 0; i < flight.length; i++) {
    const phase = t + i * 1.89
    const x = flight[i][0] + 0.52 * Math.sin(phase * 0.51)
    const y = flight[i][1] + 0.37 * Math.sin(phase * 0.85)
    const z = flight[i][2] + 0.42 * Math.sin(phase * 0.64)
    const beat = Math.max(0, Math.sin(phase * 1.25)) ** 2
    const flap = Math.sin(phase * 19) * beat
    const tip = Math.sin(phase * 19 - 0.65) * beat
    const bank = 0.13 * Math.sin(phase * 0.76)
    const k = i * 36
    point(p,k,x,y,z,bank,0,0,-.38)
    point(p,k+3,x,y,z,bank,-.091,0,-.13)
    point(p,k+6,x,y,z,bank,.091,0,-.13)
    point(p,k+9,x,y,z,bank,0,0,.23)
    point(p,k+12,x,y,z,bank,-.14,.02,.45)
    point(p,k+15,x,y,z,bank,.14,.02,.45)
    for (let side = -1; side <= 1; side += 2) {
      const wing = k + (side < 0 ? 18 : 27)
      point(p,wing,x,y,z,bank,side*.41,.07 + .16*flap,-.19)
      point(p,wing+3,x,y,z,bank,side*.44,.07 + .16*flap,.12)
      point(p,wing+6,x,y,z,bank,side*(.83 - .14*tip*tip),.045 + .42*tip,.13)
    }
  }
}

function point(p: Float32Array, k: number, x: number, y: number, z: number, bank: number, dx: number, dy: number, dz: number) {
  p[k] = x + dx
  p[k+1] = y + dy + bank * dx
  p[k+2] = z + dz
}
