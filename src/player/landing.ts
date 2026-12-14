/** The weight of a landing: a short downward spring for the view and the gun. Metres, seconds. */
export type Spring = { x: number; v: number }

const STIFFNESS = 180
const DAMPING = 26.8 // about critical: one dip, no bouncing
const MIN_FALL = 4 // a kerb or a slope is not a landing
const MIN_AIR = 0.25
const KICK_PER_SPEED = 0.34
const MAX_KICK = 3
const MAX_STEP = 1 / 240 // coarser steps flatten the dip

/** Downward speed to give the spring when the feet touch ground, 0 if it was not a real fall. */
export function landKick(fallSpeed: number, airTime: number): number {
  if (fallSpeed < MIN_FALL || airTime < MIN_AIR) return 0
  return Math.min(fallSpeed * KICK_PER_SPEED, MAX_KICK)
}

/** Advance the spring. Long frames are cut into short steps so it can never blow up. */
export function stepSpring(s: Spring, dt: number): Spring {
  let { x, v } = s
  for (let left = Math.min(dt, 0.25); left > 0; left -= MAX_STEP) {
    const h = Math.min(left, MAX_STEP)
    v += (-STIFFNESS * x - DAMPING * v) * h
    x += v * h
  }
  return { x, v }
}

/** Shared between the player camera and the gun: how far down the view is right now. */
export const landing: Spring = { x: 0, v: 0 }
