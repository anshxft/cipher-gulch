import * as THREE from 'three'
import type { MeshBVH } from 'three-mesh-bvh'

/**
 * The first-person hands (public/models/hands.glb): posing them, and fitting them to a gun so no part of a hand goes
 * into the gun. Everything here works in whatever space the rig's root is placed in.
 */

export type Side = 'R' | 'L'

/** Where a hand points and faces (gun space), and how far each finger may close (0 open .. 1 the model's fist). */
export type GripSpec = {
  fingers: THREE.Vector3
  palm: THREE.Vector3
  curl: number[]
  thumb: number
  /** where the middle of the palm goes, relative to the gun's grip point (gun space, m) */
  shift: THREE.Vector3
  /** where the trigger is from the grip point (gun space, m): the index finger is aimed at it */
  trigger?: THREE.Vector3
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize()
const spec = (f: THREE.Vector3, palm: THREE.Vector3, curl: number[], thumb = 0.8, shift: [number, number, number] = [0, 0, 0]): GripSpec => ({
  fingers: f,
  palm,
  curl,
  thumb,
  shift: new THREE.Vector3(...shift),
})
const FIST = [1.25, 1.3, 1.3, 1.3]

export const GRIPS = {
  /** right hand on a pistol grip: palm on its right side, trigger finger kept near straight */
  pistolGrip: spec(v(-0.1, -0.457, -1), v(-1, 0, 0), [0.45, 1.3, 1.3, 1.3], 0.8, [0, -0.036, 0]),
  handgun: spec(v(-0.1, -0.509, -1), v(-1, 0, 0), [0.5, 1.3, 1.3, 1.3], 0.8, [0, -0.034, -0.004]),
  /** right hand round the wrist of a wooden stock */
  stock: spec(v(-0.45, -0.587, -1), v(-0.9, -0.35, 0.1), [0.5, 1.3, 1.3, 1.3], 0.8, [0, -0.027, 0.024]),
  /** hammer grip on the knife: fingers down round the handle, thumb toward the blade */
  knife: spec(v(-0.15, -1, -0.25), v(-1, 0, 0), FIST, 1),
  /** left hand under a handguard, fingers up its far side */
  handguard: spec(v(0.85, 0.2, -0.5), v(0.1, 1, 0), [1.1, 1.15, 1.15, 1.15], 0.5),
  /** left hand on an upright front grip */
  foregrip: spec(v(0.15, -0.2, -1), v(1, 0, 0), FIST),
  /** left hand wrapped over the firing hand */
  support: spec(v(0.55, -0.35, -0.75), v(0.85, 0.1, 0.5), [1, 1.1, 1.1, 1.1], 0.4),
  /** a hand that has left the gun to work it: turned in toward the gun, fingers up */
  reachR: spec(v(-0.5, 0.6, -0.6), v(-1, 0.1, 0.2), [0.45, 0.55, 0.6, 0.65], 0.4),
  reachL: spec(v(0.3, 0.8, -0.5), v(1, 0.1, 0.2), [0.45, 0.55, 0.6, 0.65], 0.4),
}
// where the trigger finger is aimed, a little right of the gun so it rests along the frame
GRIPS.pistolGrip.trigger = new THREE.Vector3(0.028, -0.01, -0.035)
GRIPS.stock.trigger = new THREE.Vector3(0.038, -0.01, -0.075)
GRIPS.handgun.trigger = new THREE.Vector3(0.038, -0.01, -0.075)

export type GripName = keyof typeof GRIPS

/** Which hold each gun takes: [firing hand, support hand]. */
export const HOLD: Record<string, [GripName, GripName]> = {
  rifle: ['pistolGrip', 'handguard'],
  m4: ['pistolGrip', 'handguard'],
  smg: ['pistolGrip', 'handguard'],
  lmg: ['pistolGrip', 'handguard'],
  tommy: ['pistolGrip', 'foregrip'],
  sniper: ['stock', 'handguard'],
  shotgun: ['stock', 'handguard'],
  lever: ['stock', 'handguard'],
  double: ['stock', 'handguard'],
  pistol: ['handgun', 'support'],
  heavy: ['handgun', 'support'],
  mauser: ['handgun', 'support'],
  knife: ['knife', 'support'],
}

/** Frames of the model's own clip: hand open, and closed. */
const OPEN_SEC = 0
const GRIP_SEC = 31 / 30
/** Flesh and glove round each bone (m, at the model's size). */
const FINGER_R = 0.0095
const PALM_R = 0.016
/** How far from the wrist, along the fingers, the middle of the palm is. */
const PALM_MID = 0.052

const FINGERS = ['Index', 'Middle', 'Ring', 'Little']

type Joint = { bone: THREE.Bone; open: THREE.Quaternion; closed: THREE.Quaternion }
export type Hand = {
  side: Side
  forearm: THREE.Bone
  hand: THREE.Bone
  /** index, middle, ring, little: three joints each, base to tip */
  chains: Joint[][]
  thumb: Joint[]
  /** rest directions and world rotations, with the root unturned and unscaled */
  restFingers: THREE.Vector3
  restPalm: THREE.Vector3
  restHand: THREE.Quaternion
  restFore: THREE.Quaternion
  foreLen: number
}
export type Rig = { root: THREE.Object3D; hands: Record<Side, Hand> }

/** Orthonormal basis from a direction and a roughly perpendicular second axis. */
function basis(dir: THREE.Vector3, second: THREE.Vector3): THREE.Matrix4 {
  const x = dir.clone().normalize()
  const y = second.clone().addScaledVector(x, -second.dot(x)).normalize()
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))
}

/** `root` must be unturned and unscaled when this is called (a fresh clone of the model). */
export function makeRig(root: THREE.Object3D, clip: THREE.AnimationClip): Rig {
  root.updateMatrixWorld(true)
  const bone = (n: string) => {
    const b = root.getObjectByName(n) as THREE.Bone | undefined
    if (!b) throw new Error(`hands.glb has no bone ${n}`)
    return b
  }
  const joint = (name: string): Joint => {
    const b = bone(name)
    const track = clip.tracks.find((t) => t.name === `${name}.quaternion`)
    const at = (sec: number) =>
      track ? new THREE.Quaternion().fromArray((track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant().evaluate(sec)).normalize() : b.quaternion.clone()
    return { bone: b, open: at(OPEN_SEC), closed: at(GRIP_SEC) }
  }
  const hand = (side: Side): Hand => {
    const forearm = bone(`Forearm${side}`)
    const h = bone(`Hand${side}`)
    const pos = (n: string) => bone(n).getWorldPosition(new THREE.Vector3())
    const wrist = pos(`Hand${side}`)
    const restFingers = pos(`Middle01${side}`).sub(wrist).normalize()
    const across = pos(`Index01${side}`).sub(pos(`Little01${side}`))
    // the two hands are mirror images: the same cross product lands on one palm and on the other's back
    const restPalm = across.cross(restFingers).normalize()
    if (side === 'L') restPalm.negate()
    return {
      side,
      forearm,
      hand: h,
      chains: FINGERS.map((f) => [1, 2, 3].map((j) => joint(`${f}0${j}${side}`))),
      thumb: [1, 2, 3].map((j) => joint(`Thumb0${j}${side}`)),
      restFingers,
      restPalm,
      restHand: h.getWorldQuaternion(new THREE.Quaternion()),
      restFore: forearm.getWorldQuaternion(new THREE.Quaternion()),
      foreLen: wrist.distanceTo(pos(`Forearm${side}`)),
    }
  }
  return { root, hands: { R: hand('R'), L: hand('L') } }
}

/** Finger curls: [finger][joint] for index..little, then the thumb. */
export type Curls = number[][]
export const curlsOf = (g: GripSpec): Curls => [...g.curl.map((c) => [c, c, c]), [g.thumb, g.thumb, g.thumb]]

const tmpQ = new THREE.Quaternion()
const tmpV = new THREE.Vector3()

/**
 * Put one hand's wrist at `wrist` with the fingers along `f` and the palm facing `n`, the forearm running back toward
 * `elbow`. `scale` is the root's scale.
 */
export function poseHand(h: Hand, wrist: THREE.Vector3, f: THREE.Vector3, n: THREE.Vector3, elbow: THREE.Vector3, curls: Curls, scale: number, extra: Extra = {}) {
  const turn = new THREE.Quaternion().setFromRotationMatrix(basis(f, n).multiply(basis(h.restFingers, h.restPalm).transpose()))
  const handQ = turn.clone().multiply(h.restHand)
  // the forearm turns with the hand (no twisted wrist), then swings so it runs back to the elbow
  const back = elbow.clone().sub(wrist).normalize()
  const foreQ = turn.clone().multiply(h.restFore)
  const along = tmpV.set(0, 1, 0).applyQuaternion(foreQ)
  foreQ.premultiply(tmpQ.setFromUnitVectors(along, back.clone().negate()))
  const parent = h.forearm.parent as THREE.Object3D
  parent.updateWorldMatrix(true, false)
  h.forearm.position.copy(parent.worldToLocal(wrist.clone().addScaledVector(back, h.foreLen * scale)))
  h.forearm.quaternion.copy(parent.getWorldQuaternion(tmpQ).invert().multiply(foreQ))
  h.hand.quaternion.copy(foreQ.invert().multiply(handQ))
  h.chains.forEach((chain, i) => chain.forEach((j, k) => j.bone.quaternion.slerpQuaternions(j.open, j.closed, curls[i][k])))
  h.thumb.forEach((j, k) => j.bone.quaternion.slerpQuaternions(j.open, j.closed, curls[4][k]))
  h.forearm.updateMatrixWorld(true)
  const { trigger, aim = 1, indexLift = 0, thumbLift = 0 } = extra
  if (trigger && aim > 0) aimFinger(h.chains[0], trigger, aim)
  if (indexLift) liftFinger(h.chains[0], n, indexLift)
  if (thumbLift) liftFinger(h.thumb, n, thumbLift)
}

/** Raise a finger off what the palm is pressed to: turn it at its base away from the palm's side. */
function liftFinger(chain: Joint[], palm: THREE.Vector3, angle: number) {
  const base = chain[0].bone
  const along = jointPos(chain[1].bone).sub(jointPos(base)).normalize()
  const axis = along.cross(palm.clone().negate()).normalize()
  turnBone(base, new THREE.Quaternion().setFromAxisAngle(axis, angle))
}

/** Rotate a bone by a world-space rotation. */
function turnBone(bone: THREE.Object3D, turn: THREE.Quaternion) {
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn)
  bone.quaternion.copy((bone.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world))
  bone.updateMatrixWorld(true)
}

/** Turn a finger at its knuckle so its first bone points at `target` (world space), by `amount` 0..1. */
function aimFinger(chain: Joint[], target: THREE.Vector3, amount: number) {
  const [base, next] = [chain[0].bone, chain[1].bone]
  const at = jointPos(base)
  const now = jointPos(next).sub(at).normalize()
  const want = target.clone().sub(at).normalize()
  turnBone(base, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, want), amount))
}

/** Where the trigger finger is aimed (world) and how far the index and thumb are raised off the gun. */
export type Extra = { trigger?: THREE.Vector3; aim?: number; indexLift?: number; thumbLift?: number }

export type Probe = { a: THREE.Vector3; b: THREE.Vector3; r: number }

const jointPos = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)

/** The segments (with flesh radius) of one finger from joint `from` on, as posed now. */
function fingerProbes(chain: Joint[], scale: number, from = 0): Probe[] {
  const pts = chain.map((j) => jointPos(j.bone))
  // the last bone has no child: carry on along its own axis, a little shorter than the one before
  const len = pts[2].distanceTo(pts[1]) * 0.8
  pts.push(new THREE.Vector3(0, len / scale, 0).applyMatrix4(chain[2].bone.matrixWorld))
  const out: Probe[] = []
  for (let k = from; k < 3; k += 1) out.push({ a: pts[k], b: pts[k + 1], r: FINGER_R * scale })
  return out
}

/** The palm and heel of the hand, as posed now. */
export function palmProbes(h: Hand, scale: number): Probe[] {
  const wrist = jointPos(h.hand)
  return h.chains.map((c) => {
    const knuckle = jointPos(c[0].bone)
    return { a: wrist.clone().lerp(knuckle, 0.25), b: knuckle, r: PALM_R * scale }
  })
}

export function handProbes(h: Hand, scale: number, moving = false): Probe[] {
  const probes = [...palmProbes(h, scale), ...h.chains.flatMap((c) => fingerProbes(c, scale)), ...fingerProbes(h.thumb, scale, moving ? 0 : 1)]
  if (moving) {
    const wrist = jointPos(h.hand)
    probes.push({ a: wrist, b: wrist.clone().lerp(jointPos(h.forearm), 0.45), r: 0.032 * scale })
  }
  return probes
}

const ray = new THREE.Ray()
const near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
const line = new THREE.Line3()

/** How many of these probes are inside (or through) the gun. `toGun` takes probe points into the gun's space. */
export function hits(probes: Probe[], bvh: MeshBVH, toGun: THREE.Matrix4 | null, give = 1, others: Probe[] = [], stopAt = 99, includeStart = false): number {
  let count = 0
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const p = new THREE.Vector3()
  const k = toGun ? toGun.getMaxScaleOnAxis() : 1
  for (const s of probes) {
    a.copy(s.a)
    b.copy(s.b)
    if (toGun) {
      a.applyMatrix4(toGun)
      b.applyMatrix4(toGun)
    }
    const r = s.r * k * give
    const len = a.distanceTo(b)
    ray.origin.copy(a)
    ray.direction.copy(b).sub(a).normalize()
    let inside = len > 1e-5 && !!bvh.raycastFirst(ray, THREE.DoubleSide, 0, len)
    for (let i = includeStart ? 0 : 1; i <= 3 && !inside; i += 1) {
      p.copy(a).lerp(b, i / 3)
      inside = !!bvh.closestPointToPoint(p, near, 0, r) && near.distance < r
      // the other hand is solid too
      for (const o of others) if (!inside) inside = line.set(o.a, o.b).closestPointToPoint(p, true, tmpV).distanceTo(p) < (o.r + s.r) * 0.7
    }
    if (inside) {
      count += 1
      if (count >= stopAt) break
    }
  }
  return count
}

export type Fit = {
  /** wrist position relative to the gun's grip point (gun space, hand at `scale`) */
  offset: THREE.Vector3
  curls: Curls
  indexLift: number
  thumbLift: number
}

/**
 * Fit one hand to a gun: bring the palm in toward the grip point until it touches, then close each finger joint by
 * joint until it touches. `rig` is a spare one (this poses it); `anchor` and the gun are in the rig root's space.
 */
export function fitHand(rig: Rig, side: Side, grip: GripSpec, anchor: THREE.Vector3, elbow: THREE.Vector3, bvh: MeshBVH, scale: number, others: Probe[] = []): Fit {
  rig.root.position.set(0, 0, 0)
  rig.root.quaternion.identity()
  rig.root.scale.setScalar(scale)
  rig.root.updateMatrixWorld(true)
  const h = rig.hands[side]
  const f = grip.fingers
  const palm = grip.palm.clone().addScaledVector(f, -grip.palm.dot(f)).normalize()
  const curls: Curls = [...grip.curl.map(() => [0, 0, 0]), [0, 0, 0]]
  const trigger = grip.trigger && anchor.clone().add(grip.trigger)
  // the trigger finger is aimed, not fitted: half bent over the trigger
  if (trigger) curls[0] = [0.15, 0.5, 0.5]
  const spot = anchor.clone().addScaledVector(grip.shift, scale)
  const wristAt = (d: number) => spot.clone().addScaledVector(f, -PALM_MID * scale).addScaledVector(palm, -d * scale)
  const lift = { trigger, indexLift: 0, thumbLift: 0 }
  const pose = (d: number) => poseHand(h, wristAt(d), f, palm, elbow, curls, scale, lift)

  // from well clear, move in until the palm would go into the gun
  let depth = 0.022
  for (let d = 0.11; d >= 0.004; d -= 0.003) {
    pose(d)
    if (hits(palmProbes(h, scale), bvh, null, 1, others, 1)) {
      depth = d + 0.003
      break
    }
  }

  // close each finger: every joint from this one on moves together until something touches, then this one stays
  const close = (chain: Joint[], i: number, max: number, first: number) => {
    for (let k = 0; k < 3; k += 1) {
      // a finger that starts inside (under a trigger guard, say) keeps closing until it comes out, then stops at contact
      let best = curls[i][k]
      let clear = false
      for (let c = best; c <= max + 1e-6; c += 0.07) {
        for (let m = k; m < 3; m += 1) curls[i][m] = c
        pose(depth)
        const touching = hits(fingerProbes(chain, scale, Math.max(k, first)), bvh, null, 1, others, 1) > 0
        if (touching && clear) break
        if (!touching) {
          clear = true
          best = c
        }
      }
      if (!clear) best = Math.min(max, 0.6)
      for (let m = k; m < 3; m += 1) curls[i][m] = best
    }
  }
  h.chains.forEach((chain, i) => {
    if (i > 0 || !trigger) close(chain, i, grip.curl[i], 0)
  })
  close(h.thumb, 4, grip.thumb, 1)
  // whatever of the trigger finger or thumb is still inside gets bent less, then raised, until it is clear
  const free = (chain: Joint[], i: number, key: 'indexLift' | 'thumbLift', from: number) => {
    const inside = () => {
      pose(depth)
      return hits(fingerProbes(chain, scale, from), bvh, null, 0.9, others)
    }
    let best = { n: inside(), lift: 0, curl: curls[i] }
    const start = curls[i]
    for (let up = 0; up <= 1.2 && best.n > 0; up += 0.15) {
      for (const k of [1, 0.6, 0.25, 0]) {
        curls[i] = start.map((c) => c * k)
        lift[key] = up
        const n = inside()
        if (n < best.n) best = { n, lift: up, curl: curls[i] }
        if (n === 0) break
      }
    }
    curls[i] = best.curl
    lift[key] = best.lift
  }
  if (trigger) free(h.chains[0], 0, 'indexLift', 0)
  free(h.thumb, 4, 'thumbLift', 1)
  pose(depth)
  return { offset: wristAt(depth).sub(anchor), curls, indexLift: lift.indexLift, thumbLift: lift.thumbLift }
}
