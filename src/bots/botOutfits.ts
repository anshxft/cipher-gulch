import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * A look of their own for each bot (called by BotModel.tsx): coat, vest and hat colours, and a hat shape that tells
 * them apart from across the street. Cosmetic only; the hitboxes in Bot.tsx do not change. Hats are primitive meshes
 * in the Head bone's frame (metres, +y up, +z forward; eyes at y 0.077), fitted over the model's helmet, which takes
 * the hat's colour.
 */

export type Hat = 'helmet' | 'cowboy' | 'fur' | 'beanie' | 'hood'

export interface BotOutfit {
  coat: string
  vest: string
  hat: Hat
  hatColor: string
  /** keeps the map's camouflage cloth instead of a plain coat */
  camo?: boolean
}

/** In the order of BOT_NAMES. */
export const BOT_OUTFITS: readonly BotOutfit[] = [
  { coat: '#73563c', vest: '#4a3322', hat: 'cowboy', hatColor: '#3b2616' },
  { coat: '#d4dbe0', vest: '#9aa6b0', hat: 'helmet', hatColor: '#e4eaee', camo: true },
  { coat: '#3a4a3c', vest: '#22301f', hat: 'fur', hatColor: '#5a4330' },
  { coat: '#2f3b52', vest: '#18223a', hat: 'cowboy', hatColor: '#17181b' },
  { coat: '#3b3f45', vest: '#6b5a3a', hat: 'beanie', hatColor: '#b58a2e' },
  { coat: '#85522f', vest: '#3a2a1e', hat: 'hood', hatColor: '#7a3b16' },
  { coat: '#5e5e3a', vest: '#3d3d1c', hat: 'helmet', hatColor: '#54561f' },
  { coat: '#63282f', vest: '#2a2226', hat: 'beanie', hatColor: '#b0525e' },
  { coat: '#4c3a55', vest: '#2e1d38', hat: 'fur', hatColor: '#c9b8a0' },
  { coat: '#1e2124', vest: '#6e2a20', hat: 'cowboy', hatColor: '#cfc8b8' },
  { coat: '#2c5557', vest: '#123f42', hat: 'hood', hatColor: '#15505a' },
  { coat: '#714030', vest: '#4a4a4e', hat: 'beanie', hatColor: '#2f7a4f' },
  { coat: '#4d6178', vest: '#26384d', hat: 'fur', hatColor: '#24262b' },
]

export const outfitFor = (index: number): BotOutfit => BOT_OUTFITS[index % BOT_OUTFITS.length]

const BUILD: Record<Hat, () => THREE.BufferGeometry[]> = {
  helmet: () => [],
  cowboy: () => [
    new THREE.CylinderGeometry(0.2, 0.2, 0.012, 28).translate(0, 0.128, 0.015), // brim
    new THREE.CylinderGeometry(0.108, 0.13, 0.125, 20).scale(1, 1, 1.12).translate(0, 0.19, 0.015), // crown
  ],
  fur: () => [new THREE.TorusGeometry(0.118, 0.036, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 1.14).translate(0, 0.135, 0.012)],
  beanie: () => [
    new THREE.TorusGeometry(0.118, 0.018, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 1.14).translate(0, 0.128, 0.012), // fold
    new THREE.SphereGeometry(0.042, 12, 10).translate(0, 0.252, 0.01), // bobble
  ],
  // open at the front (phi = pi/2 is +z) so the face and its covering still show
  hood: () => [new THREE.SphereGeometry(0.155, 20, 14, Math.PI / 2 + 1.15, Math.PI * 2 - 2.3, 0, 2.2).translate(0, 0.09, -0.01)],
}

const built = new Map<Hat, THREE.BufferGeometry | null>()

/** The hat's mesh, shared by every bot that wears it; null when the helmet itself is the hat. */
export function hatGeometry(hat: Hat): THREE.BufferGeometry | null {
  const made = built.get(hat)
  if (made !== undefined) return made
  const parts = BUILD[hat]()
  const geo = parts.length ? mergeGeometries(parts) : null
  built.set(hat, geo)
  return geo
}

const cloth = new WeakMap<THREE.Texture, THREE.Texture>()

/** A light grey copy of the uniform's texture, made once per map, that any coat colour can tint. */
function greyCloth(map: THREE.Texture): THREE.Texture {
  const made = cloth.get(map)
  if (made) return made
  const image = map.image as CanvasImageSource & { width: number; height: number }
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(image.width, 1024)
  canvas.height = Math.min(image.height, 1024)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) return map
  g.drawImage(image, 0, 0, canvas.width, canvas.height)
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height)
  const d = pixels.data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]
  const lift = 200 / Math.max(1, sum / (d.length / 4)) // the same brightness whatever the source was
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * lift)
  g.putImageData(pixels, 0, 0)
  const grey = map.clone()
  grey.source = new THREE.Source(canvas)
  grey.needsUpdate = true
  cloth.set(map, grey)
  return grey
}

/** Recolour one of the soldier's cloned materials. */
export function outfitMaterial(m: THREE.MeshStandardMaterial, outfit: BotOutfit): void {
  if (outfit.camo) return // the map's own kit: white in the snow, worn olive in the desert
  if (m.name === 'uniform') {
    if (m.map) m.map = greyCloth(m.map) // keeps the folds and blotches, so the colour reads as cloth
    m.color.set(outfit.coat)
  } else if (m.name === 'vest') {
    m.map = null
    m.color.set(outfit.vest)
  } else if (m.name === 'helmet') {
    m.map = null
    m.color.set(outfit.hatColor)
  }
}

/** Put the outfit's hat on a cloned soldier. */
export function wearHat(root: THREE.Object3D, outfit: BotOutfit): void {
  const head = root.getObjectByName('Head')
  const geo = hatGeometry(outfit.hat)
  if (!head || !geo) return
  const hat = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: outfit.hatColor, roughness: 0.9, side: THREE.DoubleSide }))
  hat.userData.mask = true // no shadow of its own, and skipped by the low-quality texture strip
  head.add(hat)
}
