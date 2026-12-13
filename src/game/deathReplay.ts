/**
 * The death replay: the last seconds of your life, seen again through the eyes of whoever got you. This file is the
 * memory and the maths; ReplayGhost.tsx records and draws you, Player.tsx moves the camera. Cosmetic only: nothing
 * here moves an actor, a hitbox or the respawn clock.
 */
import { easeAngle, lookAt } from '../player/deathCam'

/** x, y, z of the feet, yaw, eye height */
export type Pose = readonly [number, number, number, number, number]
export type Frame = { t: number; who: Record<string, Pose> }

/** how much of the past is remembered, and how much of that is played (s) */
export const KEEP_SEC = 4
export const PLAY_SEC = 2.4
/** the camera turns to the killer first, then the replay starts */
export const LEAD_SEC = 0.6
/** the last part of the clip, and the pace it plays at */
export const SLOW_SEC = 0.5
const SLOW_RATE = 0.5
const MIN_SEC = 0.5
const CHEST = 1.1

export type Shot = {
  eye: [number, number, number]
  yaw: number
  pitch: number
  fov: number
  /** where you were at this moment of the clip */
  victim: Pose
  speed: number
  fell: boolean
  /** 0..1 through the clip */
  progress: number
}

export function pushFrame(frames: Frame[], frame: Frame): void {
  // a clock that started again (the game loop restarts it) makes the old frames meaningless
  if (frames.length && frame.t < frames[frames.length - 1].t) frames.length = 0
  frames.push(frame)
  while (frames.length && frame.t - frames[0].t > KEEP_SEC + 1e-6) frames.shift()
}

export function sample(frames: readonly Frame[], t: number, id: string): Pose | null {
  let before: Frame | null = null
  for (const f of frames) {
    if (!f.who[id]) continue
    if (f.t >= t) {
      if (!before) return f.who[id]
      const a = before.who[id]
      const b = f.who[id]
      const k = (t - before.t) / (f.t - before.t || 1)
      const mix = (i: number) => a[i] + (b[i] - a[i]) * k
      return [mix(0), mix(1), mix(2), easeAngle(a[3], b[3], k), mix(4)]
    }
    before = f
  }
  return before ? before.who[id] : null
}

/** What the camera shows `since` seconds after the death; null until the replay starts, or if there is none. */
export function replayShot(frames: readonly Frame[], killerId: string, since: number): Shot | null {
  if (since < LEAD_SEC || !frames.length) return null
  const end = frames[frames.length - 1].t
  const start = Math.max(frames[0].t, end - PLAY_SEC)
  const span = end - start
  if (span < MIN_SEC) return null

  const slow = Math.min(SLOW_SEC, span)
  const fast = span - slow
  const played = since - LEAD_SEC
  const at = Math.min(span, played < fast ? played : fast + (played - fast) * SLOW_RATE)
  const t = start + at

  const killer = sample(frames, t, killerId)
  const victim = sample(frames, t, 'player')
  if (!killer || !victim) return null
  const was = sample(frames, t - 0.15, 'player') ?? victim
  const eye: [number, number, number] = [killer[0], killer[1] + killer[4], killer[2]]
  const aim = { x: victim[0], y: victim[1] + CHEST, z: victim[2] }
  const from = { x: eye[0], y: eye[1], z: eye[2] }
  const { yaw, pitch } = lookAt(from, aim)
  const distance = Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z)
  // zoom so you stay a readable size however far the shot came from
  const fov = Math.min(65, Math.max(14, (2 * Math.atan(3 / distance) * 180) / Math.PI))
  return {
    eye,
    yaw,
    pitch,
    fov,
    victim,
    speed: Math.hypot(victim[0] - was[0], victim[2] - was[2]) / 0.15,
    fell: at >= span - 0.05,
    progress: at / span,
  }
}

/** The replay running right now, shared by the recorder, the camera and the bodies that step aside for it. */
export const replay: { frames: Frame[]; shot: Shot | null; hidden: string | null } = { frames: [], shot: null, hidden: null }

/** Called every frame while dead. Returns the shot to show, and hides the killer whose eyes the camera borrows. */
export function playReplay(killerId: string | undefined, since: number): Shot | null {
  replay.shot = killerId ? replayShot(replay.frames, killerId, since) : null
  replay.hidden = replay.shot ? killerId! : null
  return replay.shot
}

export function stopReplay(): void {
  replay.shot = null
  replay.hidden = null
}
