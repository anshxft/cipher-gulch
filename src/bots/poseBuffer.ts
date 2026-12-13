import type { Object3D } from 'three'

// Three's mixer can skip identical keys. Remove last frame's procedural rotation
// before it samples the next pose, even if the clip is paused or clamped.
export function poseBuffer(nodes: (Object3D | undefined)[]) {
  const bones = nodes.filter((node): node is Object3D => !!node)
  const base = bones.map(bone => bone.quaternion.clone())
  return {
    restore() {
      for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(base[i])
    },
    capture() {
      for (let i = 0; i < bones.length; i++) base[i].copy(bones[i].quaternion)
    },
  }
}
