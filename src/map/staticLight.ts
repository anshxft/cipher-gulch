import * as THREE from 'three'
import { TOWN_BOUNDS, TOWN_SOLIDS } from './town'
import { townDetail } from './detail'
import { HIDDEN } from './building'

// One metre probes. Store indirect sky visibility and warm spill separately.
// This CPU field never becomes a 3D texture or a per-frame shader lookup.
const { minX, minZ, maxX, maxZ } = TOWN_BOUNDS
const W = maxX - minX, D = maxZ - minZ, H = 14
const offset = (x: number, y: number, z: number) => (y * D + z - minZ) * W + x - minX
function bake() {
  const shade = new Uint8Array(W * D * H)
  const warm = new Uint8Array(shade.length)
  for (const { pos: [x,y,z], size: [w,h,d], color } of TOWN_SOLIDS) {
    if (color === HIDDEN || Math.max(w,d) < 1 || y < .4) continue
    const roof = Math.min(w,d) > 2 && h < .6
    const reach = roof ? 3.5 : 1.5
    const top = Math.min(H-1, Math.floor(y+h/2))
    for (let j = Math.max(0, Math.floor(y-h/2-reach)); j <= top; j++) {
      const drop = Math.max(0, y-h/2-j-.5)
      for (let b = Math.max(minZ, Math.floor(z-d/2-1)); b < Math.min(maxZ,z+d/2+1); b++) {
        const dz = Math.max(0,Math.abs(b+.5-z)-d/2)
        for (let a = Math.max(minX,Math.floor(x-w/2-1)); a < Math.min(maxX,x+w/2+1); a++) {
          const dx = Math.max(0,Math.abs(a+.5-x)-w/2)
          const k = offset(a,j,b)
          const amount = (1-Math.min(1,dx*dx+dz*dz)) * Math.max(0,1-drop/reach)
          shade[k] = Math.min(60, shade[k] + (roof ? 46 : 21)*amount)
        }
      }
    }
  }
  for (const [x,y,z] of townDetail().lamps) {
    for (let j = Math.max(0,Math.floor(y-3)); j < Math.min(H,y+1); j++) {
      for (let b = Math.max(minZ,Math.floor(z-4)); b < Math.min(maxZ,z+4); b++) {
        for (let a = Math.max(minX,Math.floor(x-4)); a < Math.min(maxX,x+4); a++) {
          const r2 = (a+.5-x)**2 + (b+.5-z)**2 + (j+.5-y)**2
          const k = offset(a,j,b)
          warm[k] = Math.max(warm[k], Math.round(255*Math.max(0,1-r2/16)**2))
        }
      }
    }
  }
  return { shade, warm }
}

let field: ReturnType<typeof bake> | undefined
export function indirect(x: number,y: number,z: number,out: THREE.Color) {
  if (x < minX || x >= maxX || z < minZ || z >= maxZ || y < 0 || y >= H) return out.setRGB(1,1,1)
  field ??= bake()
  const k = offset(Math.floor(x),Math.floor(y),Math.floor(z))
  const sky = 1 - field.shade[k]/255
  const lamp = field.warm[k]/255
  return out.setRGB(sky + lamp*.32, sky + lamp*.13, sky + lamp*.025)
}

// Each model owns its vertex colors. Bake once even on React remounts.
const baked = new WeakSet<THREE.BufferGeometry>()
export function lightModel(mesh: THREE.Mesh) {
  const geometry = mesh.geometry
  const { color, position } = geometry.attributes
  if (!color || baked.has(geometry)) return
  baked.add(geometry)
  const p = new THREE.Vector3(), tint = new THREE.Color()
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    indirect(p.x,p.y,p.z,tint)
    color.setXYZ(i,color.getX(i)*tint.r,color.getY(i)*tint.g,color.getZ(i)*tint.b)
  }
  color.needsUpdate = true
}

export function lightInstances(root: THREE.Group) {
  root.updateWorldMatrix(true,true)
  const m = new THREE.Matrix4(), tint = new THREE.Color()
  root.traverse(obj => {
    if (!(obj instanceof THREE.InstancedMesh) || obj.instanceColor || !obj.count) return
    for (let i=0; i<obj.count; i++) {
      obj.getMatrixAt(i,m)
      const a = m.premultiply(obj.matrixWorld).elements
      obj.setColorAt(i,indirect(a[12],a[13],a[14],tint))
    }
    if (obj.instanceColor) (obj.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true
  })
}
