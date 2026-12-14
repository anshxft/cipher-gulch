import * as THREE from 'three'

// UV regions authored in scripts/heritage.py. One non-animated atlas for all
// storefronts, including the dial, so letters and joinery cost no extra draws.
export function storefrontAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')!
  let seed = 1877
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  rect('#fff', 0, 0, 1024, 512)
  // Painted clapboard with rebated edges, staggered butt joints and nail heads.
  for (let y = 0; y < 256; y += 16) {
    for (let x = -rand() * 180; x < 768; x += 217) {
      rect(`rgba(61,47,37,${rand() * .17})`, x, y, 217, 16)
      rect('#241b1885', x, y, 217, 1.6)
      rect('#45332944', x, y + 1, 217, 2)
      rect('#20171588', x, y, 1, 16)
      rect('#322b27ad', x + 4, y + 10, 1.4, 1.4)
      rect('#322b27ad', x - 4, y + 10, 1.4, 1.4)
    }
  }
  rect('#aeaca1', 0, 256, 768, 152)
  for (let y = 256; y < 406; y += 5) {
    for (let x = y % 2 ? -6 : 0; x < 768; x += 13) {
      const v = 195 + Math.floor(rand() * 60)
      rect(`rgb(${v},${v - 5},${v - 10})`, x, y, 12.4, 4.25)
    }
  }
  for (let i = 0; i < 5800; i++) {
    const y = rand() * 512
    const brick = y > 256 && y < 407
    rect(i % 3 ? '#412f2416' : '#73665b21', rand() * 760, y, rand() * (brick ? 5 : 65), .35 + rand())
  }
  // Old enamel dial and concentric bronze lip.
  c.translate(896, 128)
  const rim = c.createRadialGradient(-20, -20, 20, 0, 0, 121)
  rim.addColorStop(0, '#fffef5')
  rim.addColorStop(.84, '#e5ddcc')
  rim.addColorStop(1, '#695949')
  c.fillStyle = rim
  c.fillRect(-128, -128, 256, 256)
  c.fillStyle = '#272523'
  c.font = 'bold 23px Georgia, serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const hours = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']
  for (let i = 0; i < 60; i++) {
    c.fillRect(-1, -106, 2, i % 5 ? 4 : 9)
    if (i % 5 === 0) c.fillText(hours[i / 5], 0, -81)
    c.rotate(Math.PI / 30)
  }
  c.rotate(-Math.PI / 3)
  c.fillRect(-5, -52, 10, 62)
  c.rotate(Math.PI / 2)
  c.fillRect(-3, -68, 6, 80)
  c.beginPath()
  c.arc(0, 0, 8, 0, Math.PI * 2)
  c.fill()
  const map = new THREE.CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = THREE.SRGBColorSpace
  return map
}
