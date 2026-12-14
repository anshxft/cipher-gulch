// sin(time + phase) via angle addition. Only the time term changes each frame.
export function weatherMotion(count: number) {
  const phases = new Float64Array(count * 4)
  for (let i = 0; i < count; i++) {
    phases[4*i] = Math.cos(i * 0.13)
    phases[4*i+1] = Math.sin(i * 0.13)
    phases[4*i+2] = Math.cos(i)
    phases[4*i+3] = Math.sin(i)
  }
  let sx = 0, cx = 1, sy = 0, cy = 1
  return {
    update(t: number) {
      sx = Math.sin(t * 0.7)
      cx = Math.cos(t * 0.7)
      sy = Math.sin(t * 1.3)
      cy = Math.cos(t * 1.3)
    },
    sway: (i: number) => sx * phases[4*i] + cx * phases[4*i+1],
    lift: (i: number) => sy * phases[4*i+2] + cy * phases[4*i+3],
  }
}
