import * as THREE from 'three'
import { TOWN_BOUNDS } from './town'
import { FOOTPRINTS } from './snowGround'
import { townDetail } from './detail'

let fixtures: ReturnType<typeof townDetail>['lamps'] | undefined
const lamps = () => fixtures ??= townDetail().lamps

// Evaluate once per static instance, never per frame. A short falloff keeps
// shelf and floor bounce separate from the story above.
export function lampBounce([x,y,z]: number[]) {
  let spill = 0
  for (const [lx,ly,lz] of lamps()) {
    const dy = ly - y
    if (dy < -.55 || dy > 3.15 || Math.abs(x-lx) > 4 || Math.abs(z-lz) > 4) continue
    const k = Math.max(0, 1 - ((x-lx)**2 + (z-lz)**2 + dy*dy*.6) / 16)
    spill = Math.max(spill, k*k)
  }
  return spill
}

let atlas: THREE.DataTexture | undefined

// Bake static eave occlusion and soft pools of lantern spill once per map load.
// RG channels store independent shade and warmth, sampled only by snow and slush.
export function groundLight() {
  if (atlas) return atlas
  const size = 512
  const { minX, minZ, maxX } = TOWN_BOUNDS
  const step = (maxX - minX) / size
  const data = new Uint8Array(size * size * 2)
  function stamp(x: number, z: number, w: number, d: number, radius: number, channel: number) {
    const startX = Math.max(0, Math.floor((x-w-radius-minX)/step))
    const startZ = Math.max(0, Math.floor((z-d-radius-minZ)/step))
    for (let j = startZ; j < size && j * step + minZ < z+d+radius; j++) {
      for (let i = startX; i < size && i * step + minX < x+w+radius; i++) {
        const dx = Math.max(0, Math.abs((i+.5)*step + minX - x) - w)
        const dz = Math.max(0, Math.abs((j+.5)*step + minZ - z) - d)
        const a = Math.max(0, 1 - Math.hypot(dx,dz)/radius)
        const at = (j*size + i)*2 + channel
        data[at] = Math.max(data[at], Math.round(255*a*a))
      }
    }
  }
  for (const f of FOOTPRINTS) stamp(f.x,f.z,f.hw,f.hd,2.1,0)
  for (const [x,y,z] of lamps()) if (y < 4) stamp(x,z,0,0,3.6,1)
  atlas = new THREE.DataTexture(data,size,size,THREE.RGFormat)
  atlas.minFilter = atlas.magFilter = THREE.LinearFilter
  atlas.needsUpdate = true
  return atlas
}
