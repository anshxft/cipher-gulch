import { telegraphPrint } from './telegraphPrint'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DEPOT } from './compound'
import { DISTRICT_NAMED } from './town'

// Hand-set letterpress notices. One small atlas and a single draw, no remote fonts.
export function Notices() {
  const { geometry, map } = useMemo(() => {
    const paper = document.createElement('canvas')
    paper.width = 1536
    paper.height = 384
    const ink = paper.getContext('2d')!
    const x = DEPOT.x - DEPOT.w / 2
    const z = DEPOT.z - DEPOT.d / 2
    const jail = DISTRICT_NAMED.find(p => p.name === 'JAIL')?.def
    const prints = [
      { title: 'EXPRESS', line: 'MAIL STAGE', foot: 'DAILY AT SIX', at: [x + 8.3, 1.58, z + 8.16], yaw: 0 },
      { title: 'FREIGHT', line: 'SILVER CREEK', foot: 'GOODS OFFICE', at: [x + 23, 1.65, z + 12.84], yaw: Math.PI },
      { title: 'CIPHER', line: 'GULCH', foot: 'SILVER CREEK', at: [-8.17, 1.58, 6.3], yaw: -Math.PI / 2 },
      { title: 'ZAMA', line: 'CIPHER GULCH', foot: 'PRIVATE TELEGRAPH', at: [8.17, 1.64, 24], yaw: Math.PI / 2 },
      { title: 'GULCH', line: 'WINTER FAIR', foot: 'AT THE DEPOT', at: [9.17, 1.63, 5.9], yaw: Math.PI / 2 },
      ...(jail ? [{ title: 'NOTICE', line: 'COUNTY JAIL', foot: 'VISITS AT NOON', at: [jail.x - 1.57, 1.62, jail.z + jail.d / 2 - .16], yaw: Math.PI }] : []),
    ]
    const sheets = prints.map(({ title, line, foot, at, yaw }, i) => {
      ink.save()
      ink.translate(256 * i, 0)
      if (title === 'ZAMA') {
        telegraphPrint(ink)
      } else {
        ink.fillStyle = ['#cfb17a', '#dfc79b', '#c9a77a', '#deb883', '#f1c331', '#ceb392'][i]
        ink.fillRect(0, 0, 256, 384)
        ink.strokeStyle = ink.fillStyle = '#432f21'
        ink.lineWidth = 4
        ink.strokeRect(11, 11, 234, 362)
        ink.textAlign = 'center'
        ink.font = 'bold 52px Georgia, serif'
        ink.fillText(title, 128, 83, 205)
        ink.fillRect(26, 102, 204, 3)
        ink.font = 'bold 27px Georgia, serif'
        ink.fillText(line, 128, 147, 206)
        ink.font = '92px serif'
        ink.fillText('★', 128, 255)
        ink.fillRect(26, 285, 204, 3)
        ink.font = 'bold 22px Georgia, serif'
        ink.fillText(foot, 128, 336, 204)
        ink.fillStyle = 'rgba(87,48,22,.1)'
        for (let j = 0; j < 850; j++) ink.fillRect((j * 137) % 251, (j * 109) % 383, 1 + j % 5, 2)
      }
      ink.restore()
      const plane = new THREE.PlaneGeometry(.56, .84)
      const uv = plane.getAttribute('uv')
      for (let j = 0; j < uv.count; j++) uv.setX(j, (i + .01 + .98 * uv.getX(j)) / 6)
      return plane.rotateZ((i - 1) * .038).rotateY(yaw).translate(at[0], at[1], at[2])
    })
    const geometry = mergeGeometries(sheets)
    sheets.forEach(sheet => sheet.dispose())
    const map = new THREE.CanvasTexture(paper)
    map.colorSpace = THREE.SRGBColorSpace
    return { map, geometry }
  }, [])
  useEffect(() => () => map.dispose(), [map])
  return <mesh geometry={geometry} receiveShadow raycast={() => {}}>
    <meshLambertMaterial map={map} />
  </mesh>
}
