import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DISTRICT_NAMED } from './town'

// Small tabletop still lifes on the district's existing tables, no new colliders.
export function Workshop() {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    function add(g: THREE.BufferGeometry, tint: string) {
      const mesh = g.index ? g.toNonIndexed() : g
      const rgb = new THREE.Color(tint)
      const colors = new THREE.BufferAttribute(new Float32Array(mesh.attributes.position.count * 3), 3)
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i,rgb.r,rgb.g,rgb.b)
      mesh.setAttribute('color',colors)
      parts.push(mesh)
    }
    for (const { name, def } of DISTRICT_NAMED) {
      if (name === 'JAIL') continue
      const x = def.x + (def.w-.6)*.12, z = def.z + (def.d-.6)*.08
      const box = (dx:number,y:number,dz:number,w:number,h:number,d:number,c:string) =>
        add(new THREE.BoxGeometry(w,h,d).translate(x+dx,.79+y,z+dz),c)
      const tin = (dx:number,y:number,dz:number,r:number,h:number,c:string) =>
        add(new THREE.CylinderGeometry(r,r*.94,h,10).translate(x+dx,.79+y,z+dz),c)
      if (['DOCTOR','MERCANTILE','ASSAYER'].includes(name)) {
        box(0,.022,0,.98,.044,.5,'#6c4228')
        for (let i=0;i<5;i++) {
          const a = i*.18-.36, b = .09*Math.cos(i*3)
          tin(a,.155,b,.071,.22,i%2 ? '#386352' : '#965425')
          tin(a,.302,b,.036,.08,'#4a3221')
          tin(a,.16,b,.073,.089,'#e6cea3')
        }
      } else if (['LIVERY','FEED & SEED','BLACKSMITH'].includes(name)) {
        for (let i=0;i<5;i++) add(new THREE.TorusGeometry(.21-i*.005,.018,5,18).rotateX(Math.PI/2).translate(x-.2,.81+i*.032,z),'#ab8352')
        tin(.32,.15,0,.15,.30,'#795137')
        for (const y of [.04,.26]) tin(.32,y,0,.153,.026,'#3e3934')
        tin(.32,.301,0,.134,.003,'#2a2119')
        add(new THREE.TorusGeometry(.15,.011,5,14,Math.PI).translate(x+.32,1.06,z),'#342f29')
      } else {
        for (let i=0;i<3;i++) {
          box(-.28,.02+i*.07,.02*i,.39,.04,.29,'#6b3525')
          box(-.28,.054+i*.07,.02*i,.37,.028,.27,'#dfc891')
        }
        box(.22,.006,0,.38,.012,.33,'#efdaaf')
        tin(.47,.065,.19,.065,.13,'#303538')
        tin(.47,.14,.19,.04,.025,'#bf9858')
      }
    }
    const merged = mergeGeometries(parts)
    parts.forEach(p => p.dispose())
    return merged
  }, [])
  return <mesh geometry={geometry} receiveShadow raycast={() => {}}>
    <meshLambertMaterial vertexColors />
  </mesh>
}
