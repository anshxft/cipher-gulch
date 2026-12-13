import { describe, expect, it } from 'vitest'
import { KEEP_SEC, LEAD_SEC, PLAY_SEC, SLOW_SEC, pushFrame, replayShot, sample, type Frame } from './deathReplay'

/** Killer stands still at the origin; you walk along x, 10 m down -z, for `sec` seconds. */
function walk(sec: number): Frame[] {
  const frames: Frame[] = []
  for (let i = 0; i <= sec * 20; i += 1) {
    const t = i / 20
    pushFrame(frames, { t, who: { jesse: [0, 0, 0, 0, 1.6], player: [t, 0, -10, 0, 1.6] } })
  }
  return frames
}

describe('death replay', () => {
  it('keeps only the last few seconds', () => {
    const frames = walk(10)
    expect(frames[0].t).toBeCloseTo(10 - KEEP_SEC)
    expect(frames.at(-1)!.t).toBe(10)
  })

  it('reads a place between two recorded frames, turning the short way round', () => {
    const frames: Frame[] = [
      { t: 0, who: { a: [0, 0, 0, 3.1, 1.6] } },
      { t: 1, who: { a: [4, 0, 2, -3.1, 1.6] } },
    ]
    const mid = sample(frames, 0.5, 'a')!
    expect(mid[0]).toBeCloseTo(2)
    expect(Math.abs(mid[3])).toBeCloseTo(Math.PI, 1)
    expect(sample(frames, 0.5, 'nobody')).toBeNull()
  })

  it('waits a moment, then plays from the killer’s eyes looking at you', () => {
    const frames = walk(3)
    expect(replayShot(frames, 'jesse', LEAD_SEC - 0.1)).toBeNull()
    const shot = replayShot(frames, 'jesse', LEAD_SEC)!
    expect(shot.eye).toEqual([0, 1.6, 0])
    expect(shot.victim[0]).toBeCloseTo(3 - PLAY_SEC) // the clip is the last PLAY_SEC seconds
    expect(shot.yaw).toBeCloseTo(Math.atan2(-(3 - PLAY_SEC), 10)) // turned to where you are, 10 m down -z
    expect(shot.fell).toBe(false)
  })

  it('slows down for the last moment and then holds on the fall', () => {
    const frames = walk(3)
    const fast = PLAY_SEC - SLOW_SEC
    const beforeSlow = replayShot(frames, 'jesse', LEAD_SEC + fast)!
    expect(beforeSlow.victim[0]).toBeCloseTo(3 - SLOW_SEC)
    const halfway = replayShot(frames, 'jesse', LEAD_SEC + fast + SLOW_SEC)!
    expect(halfway.victim[0]).toBeCloseTo(3 - SLOW_SEC / 2)
    const end = replayShot(frames, 'jesse', 4.9)!
    expect(end.victim[0]).toBeCloseTo(3)
    expect(end.fell).toBe(true)
  })

  it('lands the final shot with time to see it before the 5 s respawn', () => {
    expect(replayShot(walk(3), 'jesse', 3.55)!.fell).toBe(true)
  })

  it('forgets the past if the clock starts again, instead of freezing on it', () => {
    const frames = walk(3)
    pushFrame(frames, { t: 0.1, who: { player: [9, 0, 9, 0, 1.6] } })
    expect(frames).toHaveLength(1)
    expect(frames[0].t).toBe(0.1)
  })

  it('has nothing to show for an unknown killer or a life too short to replay', () => {
    expect(replayShot(walk(3), 'nobody', 2)).toBeNull()
    expect(replayShot(walk(0.2), 'jesse', 2)).toBeNull()
  })
})
