import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BOT_NAMES } from './Bots'
import { BOT_OUTFITS, hatGeometry, outfitFor, outfitMaterial } from './botOutfits'

describe('bot outfits', () => {
  it('has one for every bot name', () => {
    expect(BOT_OUTFITS).toHaveLength(BOT_NAMES.length)
    expect(outfitFor(BOT_NAMES.length)).toBe(BOT_OUTFITS[0])
  })

  it('never gives two bots the same coat, or the same hat in the same colour', () => {
    expect(new Set(BOT_OUTFITS.map((o) => o.coat)).size).toBe(BOT_OUTFITS.length)
    expect(new Set(BOT_OUTFITS.map((o) => `${o.hat} ${o.hatColor}`)).size).toBe(BOT_OUTFITS.length)
  })

  it('leaves the camouflage bot in the kit the map gave it, and tints the others', () => {
    const paint = (name: string, index: number) => {
      const m = new THREE.MeshStandardMaterial({ color: '#808040' })
      m.name = name
      outfitMaterial(m, BOT_OUTFITS[index])
      return m.color.getHexString()
    }
    const camo = BOT_OUTFITS.findIndex((o) => o.camo)
    for (const name of ['uniform', 'vest', 'helmet']) expect(paint(name, camo)).toBe('808040')
    expect(paint('uniform', 0)).toBe(BOT_OUTFITS[0].coat.slice(1))
  })

  it('keeps every hat above the eyes, so masks and goggles stay visible from the front', () => {
    for (const { hat } of BOT_OUTFITS) {
      const geo = hatGeometry(hat)
      if (!geo) continue
      const p = geo.attributes.position
      const v = new THREE.Vector3()
      for (let i = 0; i < p.count; i += 1) {
        v.fromBufferAttribute(p, i)
        // the face is the front of the head (z > 0.08); eyes sit at y 0.077
        if (v.z > 0.08) expect(v.y).toBeGreaterThan(0.09)
      }
    }
  })
})
