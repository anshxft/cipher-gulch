import type { Vec3 } from './reloadPose'

/**
 * A reload is the same every time, so each hand's way round the gun is worked out ahead: at points along the reload a
 * set of small steps off the choreographed path is tried, and the chain of steps that stays out of the gun with the
 * least movement is kept. Looking at the whole reload at once is what stops a hand jumping from one side to the other.
 */

/** Ways off the path (gun space: +x right, +y up, +z toward the player) and how far (m). */
const WAYS: Vec3[] = [[0, -1, 0], [-1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [-1, -1, 0], [0, -1, 1], [0, -1, -1], [-1, 0, 1]]
const FAR = [0.012, 0.025, 0.04, 0.055, 0.07, 0.09, 0.11, 0.135]
const OFFSETS: Vec3[] = [
  [0, 0, 0],
  ...WAYS.flatMap((way) => {
    const length = Math.hypot(...way)
    return FAR.map((k): Vec3 => [(way[0] / length) * k, (way[1] / length) * k, (way[2] / length) * k])
  }),
]

/** Most a hand may move off its path from one sample to the next (m). */
export const MAX_STEP = 0.025
/** How close (progress) to taking hold of a part, or letting it go, counts as doing it. */
const GRAB_SPAN = 0.06
/** What passing through the gun costs: more than any way round, so it happens only when there is none. */
const BLOCKED = 10

export type PlanInput = {
  /** the path is looked at at i / (samples - 1) */
  samples: number
  /** is the hand inside the gun at sample i when moved by this offset? */
  blocked: (i: number, offset: Vec3) => boolean
  /** samples where the hand is on its grip: it stays there */
  pinned: (i: number) => boolean
  /** progress points where a hand takes a part or lets it go: there it may only move along the part (up or down) */
  grabs: number[]
}

const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Moving is cheap, moving far in one step is dear, so a jump only happens when nothing else keeps the hand out. */
const travel = (d: number) => 3 * d + (d > MAX_STEP ? 5 + 100 * d : 0)

const MOVES = OFFSETS.map((a) => OFFSETS.map((b) => travel(apart(a, b))))
/** Checks done between yields: a couple of milliseconds' worth. */
const SLICE = 8

/** The cheapest chain of one offset per sample. */
function cheapest(costs: number[][]): number[] {
  let total = costs[0]
  const from: number[][] = []
  for (let i = 1; i < costs.length; i += 1) {
    const back: number[] = []
    total = costs[i].map((cost, k) => {
      let best = 0
      for (let j = 1; j < OFFSETS.length; j += 1) if (total[j] + MOVES[j][k] < total[best] + MOVES[best][k]) best = j
      back.push(best)
      return total[best] + MOVES[best][k] + cost
    })
    from.push(back)
  }
  const chain = [total.indexOf(Math.min(...total))]
  for (let i = from.length - 1; i >= 0; i -= 1) chain.push(from[i][chain[chain.length - 1]])
  return chain.reverse()
}

/**
 * Returns one offset per sample, yielding often so the work can be spread over frames. Checking the gun is the slow
 * part, so only the steps a chain actually takes are checked: take the cheapest chain supposing the rest are clear,
 * check it, mark what was blocked, and repeat until the whole chain has been checked.
 */
export function* planHand({ samples, blocked, pinned, grabs }: PlanInput): Generator<void, Vec3[]> {
  const costs = Array.from({ length: samples }, (_, i) => {
    if (pinned(i)) return OFFSETS.map((_, k) => (k === 0 ? 0 : Infinity))
    const p = i / (samples - 1)
    const grabbing = grabs.some((g) => Math.abs(p - g) < GRAB_SPAN)
    return OFFSETS.map((o) => apart(o, OFFSETS[0]) + (grabbing ? 3 * Math.hypot(o[0], o[2]) : 0))
  })
  const checked = costs.map(() => new Set<number>())
  let checks = 0
  for (;;) {
    const chain = cheapest(costs)
    yield
    let found = false
    for (const [i, k] of chain.entries()) {
      if (pinned(i) || checked[i].has(k)) continue
      checked[i].add(k)
      if (blocked(i, OFFSETS[k])) {
        costs[i][k] += BLOCKED
        found = true
      }
      checks += 1
      if (checks % SLICE === 0) yield
    }
    if (!found) return chain.map((k) => OFFSETS[k])
  }
}

// Monotone Hermite interpolation. Stop at direction changes and pinned
// samples instead of overshooting a checked pose or snapping through a corner.
function tangent(a: number, b: number) {
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
}

export function offsetAt(path: Vec3[], p: number): Vec3 {
  const last = path.length - 1
  const x = Math.min(1, Math.max(0, p)) * last
  const i = Math.floor(x)
  const a = path[i]
  const b = path[Math.min(last, i + 1)]
  const prev = path[Math.max(0, i - 1)]
  const next = path[Math.min(last, i + 2)]
  const t = x - i
  const u = 1 - t
  const axis = (k: number) => {
    const d = b[k] - a[k]
    return a[k] + d * t * t * (3 - 2 * t)
      + u * t * (u * tangent(a[k] - prev[k], d) - t * tangent(d, next[k] - b[k]))
  }
  return [axis(0), axis(1), axis(2)]
}
