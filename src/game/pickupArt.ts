import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PickupKind } from './pickupRules'

// Local +Z is the front. Bake all trim into one vertex-coloured mesh per kind.
export function pickupGeometry(kind: PickupKind) {
  const parts: T.BufferGeometry[] = []
  function put(raw: T.BufferGeometry, tint: string, x: number, y: number, z: number, angle = 0) {
    const g = raw.index ? raw.toNonIndexed() : raw
    g.deleteAttribute('uv')
    g.rotateZ(angle).translate(x,y,z)
    const p = g.getAttribute('position')
    const rgb = new Float32Array(p.count * 3)
    const c = new T.Color(tint)
    for (let i = 0; i < p.count; i++) {
      const k = 0.92 + 0.08 * Math.sin(p.getX(i)*197 + p.getY(i)*139 + p.getZ(i)*71)
      rgb.set([c.r*k,c.g*k,c.b*k],i*3)
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts.push(g)
  }
  function box(c:string,x:number,y:number,z:number,w:number,h:number,d:number,r=0,angle=0) {
    put(r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),c,x,y,z,angle)
  }
  const trim = '#302d24', olive = '#616347', web = '#878260', brass = '#bc9964', linen = '#e1d3af'
  if (kind === 'armor') {
    // Two tapered panels leave the neck and arm openings hollow.
    const outline = new T.Shape()
    outline.moveTo(-.21,-.245)
    for (const [x,y] of [[-.225,-.20],[-.225,.035],[-.155,.17],[-.07,.17],[-.043,.135],[.043,.135],[.07,.17],[.155,.17],[.225,.035],[.225,-.20],[.21,-.245]]) outline.lineTo(x,y)
    outline.closePath()
    const panel = new T.ExtrudeGeometry(outline,{depth:.038, bevelSegments:1, bevelThickness:.008, bevelSize:.008})
    put(panel.clone(),trim,0,0,0)
    put(panel,olive,0,0,.055)
    for (const side of [-1,1]) {
      const x = side*.113
      box(olive,x,.207,.047,.076,.179,.097,.019,-side*.09)
      box(trim,x,.196,.097,.082,.036,.018,.006)
      box(web,x,.197,.106,.059,.022,.006)
      box(trim,side*.226,-.103,.047,.066,.177,.088,.014)
      for (const y of [-.15,-.069]) box(web,side*.229,y,.095,.057,.046,.015)
    }
    box(trim,0,.06,.104,.298,.124,.021,.009)
    for (const y of [.026,.061,.096]) box(web,0,y,.117,.284,.021,.008)
    for (let i=-3;i<=3;i++) box(olive,i*.039,.061,.123,.006,.099,.005)
    for (const x of [-.129,0,.129]) {
      box('#454832',x,-.115,.124,.119,.193,.062,.014)
      box(olive,x,-.069,.157,.121,.091,.021,.009)
      box(web,x,-.109,.17,.032,.067,.008)
      box(trim,x,-.127,.177,.043,.024,.009)
      box(brass,x,-.127,.183,.023,.006,.004)
    }
  } else if (kind === 'medkit') {
    box('#664332',0,0,.045,.45,.31,.09,.023)
    box(trim,0,0,.092,.448,.308,.019,.008)
    box(linen,0,0,.131,.45,.31,.067,.022)
    box('#922f25',0,0,.166,.17,.056,.005)
    for(const y of [-.056,.056]) box('#922f25',0,y,.166,.056,.056,.005)
    for (const s of [-1,1]) {
      box('#704835',s*.15,0,.086,.041,.318,.173,.008)
      box(brass,s*.15,-.088,.175,.055,.048,.01,.004)
      box(trim,s*.15,-.088,.181,.036,.025,.004)
      box(trim,s*.066,-.17,.086,.022,.052,.025)
    }
    box('#54392b',0,-.197,.086,.154,.023,.029,.009)
  } else if (kind === 'bandage') {
    for(const x of [-.076,.076]) {
      const roll = (r:number,h:number,y:number,c:string) => put(new T.CylinderGeometry(r,r,h,20),c,x,y,.07)
      roll(.07,.202,0,linen)
      roll(.072,.069,0,'#8f513e')
      roll(.073,.04,0,'#cfad77')
      for(const s of [-1,1]) {
        roll(.049,.005,s*.102,'#bfa882')
        roll(.023,.006,s*.105,trim)
        roll(.071,.005,s*.081,'#c4b695')
      }
    }
  } else if (kind === 'inhaler') {
    box('#28577d',0,-.02,.055,.108,.192,.11,.018)
    box('#497faa',0,-.093,.092,.108,.065,.158,.012)
    box(linen,0,-.093,.171,.094,.049,.027,.009)
    put(new T.CylinderGeometry(.041,.041,.061,16),'#c6c7bc',0,.099,.055)
    box(linen,0,.009,.112,.074,.064,.006)
    box('#234969',0,.01,.116,.046,.012,.004)
  } else {
    const shell = new T.SphereGeometry(.18,20,10,0,Math.PI*2,0,Math.PI/2).scale(.98,.88,1.13).rotateX(Math.PI/2)
    put(shell,'#535941',0,0,.029)
    put(new T.TorusGeometry(.18,.014,6,24).scale(.98,1.13,1),trim,0,0,.014)
    put(new T.TorusGeometry(.171,.011,6,24).scale(.98,1.13,1),web,0,0,.073)
    box(trim,0,-.196,.037,.163,.054,.037,.014)
    for(const x of [-.158,.158]) box(olive,x,0,.055,.053,.123,.101,.018)
  }
  const geometry = mergeGeometries(parts)
  geometry.rotateX(-Math.PI/2)
  geometry.computeBoundingBox()
  geometry.translate(0,-geometry.boundingBox!.min.y,0)
  geometry.computeBoundingSphere()
  return geometry
}
