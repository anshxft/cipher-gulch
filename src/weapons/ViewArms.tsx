import { useEffect, useMemo, type RefObject } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { MeshBVH } from 'three-mesh-bvh'
import { VIEWMODEL_LAYER } from './hitscan'
import { curlsOf, fitHand, GRIPS, handProbes, hits, HOLD, makeRig, palmProbes, poseHand, type Curls, type Fit, type GripName, type Hand, type Rig, type Side } from './handRig'
import { offsetAt, planHand } from './handPlan'
import type { Vec3 } from './reloadPose'

const URL = '/models/hands.glb'

/** The gun in hand, so hands can be fitted to it and kept out of it. */
export type ArmGun = {
  key: string
  /** the group the gun's points are measured in */
  space: THREE.Object3D
  /** grip and support points, in that space */
  grip: [number, number, number]
  support: [number, number, number]
  solid: MeshBVH
  /** the same gun with its magazine out */
  bare: MeshBVH
}

/**
 * Where each hand should grip this frame (world space), or null to tuck that arm out of view.
 * `frame` is the gun's world rotation so the hands tilt, recoil and bob with it;
 * `reach` / `rreach` (0..1) is how far the support / firing hand has left the gun to work a reload.
 */
export type ArmTargets = {
  right: THREE.Vector3 | null
  left: THREE.Vector3 | null
  frame: THREE.Quaternion | null
  reach: number
  rreach: number
  scale: number
  gun?: ArmGun | null
  magOut?: boolean
  reload?: ArmReload | null
}
/** The reload of the gun in hand, so each hand's way round the gun can be planned before it is needed. */
export type ArmReload = {
  /** progress now, 0 when not reloading */
  p: number
  /** where both hands' anchors are (gun space) and how far they have left the gun, at any progress */
  at: (p: number) => { right: Vec3; left: Vec3; reach: number; rreach: number; magOut: boolean }
  /** progress points where the support hand takes a magazine out and seats one */
  grabs: number[]
}
/** Draws the arms and returns where the support hand's palm ended up (world), so what it holds can be put in it. */
export type ArmsUpdate = (camera: THREE.Camera, targets: ArmTargets, visible: boolean) => THREE.Vector3 | null

/** First-person hands are drawn a touch longer than life (every FPS does this). */
const ARM_SCALE = 1.1
/** Where each forearm runs back to, camera space: low and out to its side, off the bottom of the screen. */
const ELBOW = { R: new THREE.Vector3(0.34, -0.5, -0.05), L: new THREE.Vector3(-0.4, -0.52, -0.2) }
const TUCK = { R: new THREE.Vector3(0.25, -0.55, -0.2), L: new THREE.Vector3(-0.25, -0.55, -0.2) }
/** A fit is done in gun space, where the elbows sit about here. */
const FIT_ELBOW = { R: new THREE.Vector3(0.3, -0.35, 0.45), L: new THREE.Vector3(-0.35, -0.35, 0.1) }

/** Fit both hands to a gun, once: the firing hand first, then the support hand round the gun and that hand. */
function fitGun(spare: Rig, gun: ArmGun): Record<Side, Fit> {
  const [r, l] = HOLD[gun.key] ?? HOLD.rifle
  const R = fitHand(spare, 'R', GRIPS[r], new THREE.Vector3(...gun.grip), FIT_ELBOW.R, gun.solid, ARM_SCALE)
  const others = l === 'support' ? handProbes(spare.hands.R, ARM_SCALE) : []
  const L = fitHand(spare, 'L', GRIPS[l], new THREE.Vector3(...gun.support), FIT_ELBOW.L, gun.solid, ARM_SCALE, others)
  return { R, L }
}

const mix = (a: Curls, b: Curls, t: number): Curls => a.map((f, i) => f.map((c, k) => c + (b[i][k] - c) * t))

type Held = {
  fit: Fit | null
  grip: GripName | null
  /** where the hand's anchor is, or where to park it when it has nothing to hold */
  anchor: THREE.Vector3 | null
  parked: THREE.Vector3
  elbow: THREE.Vector3
  frame: THREE.Quaternion
  reach: number
  /** how much bigger than life the viewmodel is being drawn, and the hands' own scale */
  gunScale: number
  scale: number
  /** the planned way off the path (gun space) */
  way?: Vec3 | null
}

/** One hand between its hold on the gun (reach 0) and working loose of it (reach 1). The same maths draws and plans. */
function holdHand(h: Hand, side: Side, { fit, grip, anchor, parked, elbow, frame, reach, gunScale, scale, way }: Held) {
  const off = side === 'R' ? GRIPS.reachR : GRIPS.reachL
  const hold = grip ? GRIPS[grip] : off
  const f = hold.fingers.clone().lerp(off.fingers, reach).normalize()
  const n = hold.palm.clone().lerp(off.palm, reach)
  n.addScaledVector(f, -n.dot(f)).normalize().applyQuaternion(frame)
  f.applyQuaternion(frame)
  const loose = off.fingers.clone().multiplyScalar(-0.05 * ARM_SCALE).addScaledVector(off.palm, -0.03 * ARM_SCALE)
  const local = fit ? fit.offset.clone().lerp(loose, reach) : loose
  // how far the planned way takes it off its path (m)
  const away = way ? Math.hypot(...way) : 0
  if (way) local.add(new THREE.Vector3(...way))
  local.multiplyScalar(gunScale)
  const wrist = anchor ? anchor.clone().add(local.applyQuaternion(frame)) : parked
  // the fingers let go first and then the hand moves, as a real hand does
  let curls = fit ? mix(fit.curls, curlsOf(off), Math.min(1, reach * 3)) : curlsOf(off)
  // the trigger finger stays on the trigger for as long as the hand is on the gun
  const trigger = fit && anchor && hold.trigger ? hold.trigger.clone().multiplyScalar(gunScale).applyQuaternion(frame).add(anchor) : undefined
  const on = 1 - reach
  const extra = { trigger, aim: on * Math.max(0, 1 - away / 0.02), indexLift: (fit?.indexLift ?? 0) * on, thumbLift: (fit?.thumbLift ?? 0) * on }
  const pose = () => poseHand(h, wrist, f, n, elbow, curls, scale, extra)
  const open = (by: number) => {
    curls = curls.map((finger) => finger.map((c) => c * by))
  }
  if (away > 0) open(0.85 ** (away / 0.012))
  return { wrist, n, pose, open }
}

/** Where the reload's path is looked at. */
const SAMPLES = 101
/** Time given to planning in one frame (ms). */
const PLAN_MS = 3
type Way = Record<Side, Vec3[]>

/** Work out, in gun space, how both hands get round this gun through its whole reload. */
function* planReload(spare: Rig, gun: ArmGun, fit: Record<Side, Fit>, reload: ArmReload): Generator<void, Way> {
  const names = HOLD[gun.key] ?? HOLD.rifle
  const still = new THREE.Quaternion()
  const at = Array.from({ length: SAMPLES }, (_, i) => reload.at(i / (SAMPLES - 1)))
  const way = (side: Side) =>
    planHand({
      samples: SAMPLES,
      grabs: side === 'L' ? reload.grabs : [],
      pinned: (i) => (side === 'L' ? at[i].reach : at[i].rreach) < 0.001,
      blocked: (i, offset) => {
        const now = at[i]
        spare.root.position.set(0, 0, 0)
        spare.root.quaternion.identity()
        spare.root.scale.setScalar(ARM_SCALE)
        spare.root.updateMatrixWorld(true)
        const h = spare.hands[side]
        holdHand(h, side, {
          fit: fit[side],
          grip: names[side === 'R' ? 0 : 1],
          anchor: new THREE.Vector3(...(side === 'R' ? now.right : now.left)),
          parked: TUCK[side],
          elbow: FIT_ELBOW[side],
          frame: still,
          reach: side === 'L' ? now.reach : now.rreach,
          gunScale: 1,
          scale: ARM_SCALE,
          way: offset,
        }).pose()
        // a little stricter than what is drawn, so the steps between samples stay clear too
        return hits(handProbes(h, ARM_SCALE, true), now.magOut ? gun.bare : gun.solid, null, 0.95, [], 1, true) > 0
      },
    })
  return { R: yield* way('R'), L: yield* way('L') }
}

/** The player's own gloved hands, fitted to each gun so they rest on it and never pass into it. */
export function ViewArms({ api }: { api: RefObject<ArmsUpdate | null> }) {
  const gltf = useGLTF(URL)
  const { shown, spare } = useMemo(() => {
    const build = () => {
      const root = cloneSkinned(gltf.scene)
      root.traverse((o) => {
        o.layers.set(VIEWMODEL_LAYER)
        o.frustumCulled = false
        ;(o as THREE.Mesh).raycast = () => {}
      })
      return makeRig(root, gltf.animations[0])
    }
    return { shown: build(), spare: build() }
  }, [gltf])

  useEffect(() => {
    const fits = new Map<string, { gun: MeshBVH; fit: Record<Side, Fit> }>()
    const inside = { R: 0, L: 0 }
    if (import.meta.env.DEV) (window as unknown as { __arms?: unknown }).__arms = { rig: shown, fits, inside, grips: GRIPS }
    // back-off steps last drawn for each hand: a detour is left one step at a time, so it never flickers
    const held = { R: 0, L: 0 }
    let heldFor = ''
    // each gun's reload path: being worked out, ready, and the one in use (only swapped between reloads)
    const ways = new Map<string, { gun: MeshBVH; job: Generator<void, Way>; ready?: Way; use?: Way }>()
    api.current = (camera, targets, visible) => {
      const { root, hands } = shown
      root.visible = visible
      if (!visible) return null
      // the hands scale with the viewmodel so they stay the same size on screen while zoomed
      const scale = ARM_SCALE * targets.scale
      root.scale.setScalar(scale)
      root.position.set(0, 0, 0)
      root.quaternion.identity()
      root.updateMatrixWorld(true)
      const { gun } = targets
      if ((gun?.key ?? '') !== heldFor) {
        heldFor = gun?.key ?? ''
        held.R = 0
        held.L = 0
      }
      let fit: Record<Side, Fit> | null = null
      if (gun) {
        let got = fits.get(gun.key)
        if (!got || got.gun !== gun.solid) {
          got = { gun: gun.solid, fit: fitGun(spare, gun) }
          fits.set(gun.key, got)
        }
        fit = got.fit
      }
      const { reload } = targets
      let way: Way | undefined
      if (gun && fit && reload) {
        let plan = ways.get(gun.key)
        if (!plan || plan.gun !== gun.solid) {
          plan = { gun: gun.solid, job: planReload(spare, gun, fit, reload) }
          ways.set(gun.key, plan)
        }
        const until = performance.now() + PLAN_MS
        while (!plan.ready && performance.now() < until) {
          const step = plan.job.next()
          if (step.done) plan.ready = step.value
        }
        if (reload.p === 0) plan.use = plan.ready
        way = plan.use
      }
      // hands live in the gun's frame, so they roll, kick and sway with it
      const frame = targets.frame ?? camera.quaternion
      const solid = gun ? (targets.magOut ? gun.bare : gun.solid) : null
      const toGun = gun ? new THREE.Matrix4().copy(gun.space.matrixWorld).invert() : null
      const names = gun ? (HOLD[gun.key] ?? HOLD.rifle) : null
      for (const side of ['R', 'L'] as Side[]) {
        const h = hands[side]
        const anchor = side === 'R' ? targets.right : targets.left
        const reach = side === 'L' ? targets.reach : targets.rreach
        const { wrist, n, pose, open } = holdHand(h, side, {
          fit: fit ? fit[side] : null,
          grip: names ? names[side === 'R' ? 0 : 1] : null,
          anchor,
          parked: TUCK[side].clone().multiplyScalar(targets.scale).applyQuaternion(camera.quaternion).add(camera.position),
          elbow: ELBOW[side].clone().multiplyScalar(targets.scale).applyQuaternion(camera.quaternion).add(camera.position),
          frame,
          reach,
          gunScale: targets.scale,
          scale,
          way: way && reload && reload.p > 0 ? offsetAt(way[side], reload.p) : null,
        })
        pose()
        // a hand on the move can cross the gun: draw it back and down, fingers opening, until it is clear
        let stuck = 0
        let steps = 0
        if (anchor && solid && toGun) {
          const down = new THREE.Vector3(0, -1, 0).applyQuaternion(frame)
          const moving = reach > 0.001
          const check = () => hits(handProbes(h, scale, moving), solid, toGun, 0.8 + reach * 0.1, [], 1, moving)
          stuck = check()
          const moveTo = (value: number) => {
            const delta = value - steps
            wrist.addScaledVector(n, -0.01 * targets.scale * delta).addScaledVector(down, 0.007 * targets.scale * delta)
            open(0.85 ** delta)
            pose()
            steps = value
            stuck = check()
          }
          while (stuck && steps < 14) moveTo(steps + 1)
          // Refine the first clear interval during motion. Always return to
          // a tested clear pose if a smaller correction still intersects.
          if (moving && steps > 0 && !stuck) {
            let clear = steps
            for (const fraction of [0.5, 0.25]) {
              moveTo(clear - fraction)
              if (!stuck) clear = steps
            }
            if (stuck) moveTo(clear)
          }
          const release = Math.max(0, held[side] - (moving ? 0.5 : 1))
          while (!stuck && steps < release) {
            const clear = steps
            moveTo(Math.min(release, steps + 1))
            if (stuck) {
              moveTo(clear)
              break
            }
          }
        }
        held[side] = steps
        inside[side] = stuck
      }
      // the middle of the palm: halfway along the bones from the wrist to the knuckles
      const palm = new THREE.Vector3()
      for (const s of palmProbes(hands.L, scale)) palm.add(s.a).add(s.b)
      return palm.divideScalar(8)
    }
    return () => {
      api.current = null
    }
  }, [api, shown, spare])

  return <primitive object={shown.root} />
}

useGLTF.preload(URL)
