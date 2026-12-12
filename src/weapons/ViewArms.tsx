import { useEffect, useMemo, type RefObject } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { MeshBVH } from 'three-mesh-bvh'
import { VIEWMODEL_LAYER } from './hitscan'
import { curlsOf, fitHand, GRIPS, handProbes, hits, HOLD, makeRig, poseHand, type Curls, type Fit, type Rig, type Side } from './handRig'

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
}
/** Returns how far (world) the support hand was moved off its path to stay out of the gun, so what it holds can follow. */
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
    api.current = (camera, targets, visible) => {
      const detour = new THREE.Vector3()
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
      // hands live in the gun's frame, so they roll, kick and sway with it
      const frame = targets.frame ?? camera.quaternion
      const solid = gun ? (targets.magOut ? gun.bare : gun.solid) : null
      const toGun = gun ? new THREE.Matrix4().copy(gun.space.matrixWorld).invert() : null
      const names = gun ? (HOLD[gun.key] ?? HOLD.rifle) : null
      for (const side of ['R', 'L'] as Side[]) {
        const h = hands[side]
        const reach = side === 'L' ? targets.reach : targets.rreach
        const anchor = side === 'R' ? targets.right : targets.left
        const off = side === 'R' ? GRIPS.reachR : GRIPS.reachL
        const hold = names ? GRIPS[names[side === 'R' ? 0 : 1]] : off
        const f = hold.fingers.clone().lerp(off.fingers, reach).normalize()
        const n = hold.palm.clone().lerp(off.palm, reach)
        n.addScaledVector(f, -n.dot(f)).normalize().applyQuaternion(frame)
        f.applyQuaternion(frame)
        const loose = off.fingers.clone().multiplyScalar(-0.05 * ARM_SCALE).addScaledVector(off.palm, -0.03 * ARM_SCALE)
        const local = (fit ? fit[side].offset.clone().lerp(loose, reach) : loose).multiplyScalar(targets.scale)
        const wrist = anchor
          ? anchor.clone().add(local.applyQuaternion(frame))
          : TUCK[side].clone().multiplyScalar(targets.scale).applyQuaternion(camera.quaternion).add(camera.position)
        const elbow = ELBOW[side].clone().multiplyScalar(targets.scale).applyQuaternion(camera.quaternion).add(camera.position)
        let curls = fit ? mix(fit[side].curls, curlsOf(off), reach) : curlsOf(off)
        // the trigger finger stays on the trigger for as long as the hand is on the gun
        const trigger = fit && anchor && hold.trigger ? hold.trigger.clone().multiplyScalar(targets.scale).applyQuaternion(frame).add(anchor) : undefined
        const on = 1 - reach
        const extra = { trigger, aim: on, indexLift: (fit?.[side].indexLift ?? 0) * on, thumbLift: (fit?.[side].thumbLift ?? 0) * on }
        const pose = () => poseHand(h, wrist, f, n, elbow, curls, scale, extra)
        pose()
        // a hand on the move can cross the gun: draw it back and down, fingers opening, until it is clear
        let stuck = 0
        let steps = 0
        const path = wrist.clone()
        if (anchor && solid && toGun) {
          const down = new THREE.Vector3(0, -1, 0).applyQuaternion(frame)
          stuck = hits(handProbes(h, scale), solid, toGun, 0.8)
          const move = (way: 1 | -1) => {
            wrist.addScaledVector(n, -0.01 * targets.scale * way).addScaledVector(down, 0.007 * targets.scale * way)
            curls = curls.map((finger) => finger.map((c) => c * 0.85 ** way))
            pose()
            stuck = hits(handProbes(h, scale), solid, toGun, 0.8)
            steps += way
          }
          while (stuck > 0 && steps < 14) move(1)
          // ease home a step per frame rather than snapping back, but never into the gun to do it
          while (stuck === 0 && steps < held[side] - 1) {
            move(1)
            if (stuck > 0) {
              move(-1)
              break
            }
          }
        }
        held[side] = steps
        if (side === 'L') detour.subVectors(wrist, path)
        inside[side] = stuck
      }
      return detour
    }
    return () => {
      api.current = null
    }
  }, [api, shown, spare])

  return <primitive object={shown.root} />
}

useGLTF.preload(URL)
