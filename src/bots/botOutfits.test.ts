import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BOT_NAMES } from './Bots'
import { BOT_OUTFITS, hatGeometry, outfitFor } from './botOutfits'

describe('bot outfits', () => {
  it('has one for every bot name', () => {
    expect(BOT_OUTFITS).toHaveLength(BOT_NAMES.length)
    expect(outfitFor(BOT_NAMES.length)).toBe(BOT_OUTFITS[0])
  })

  it('never gives two bots the same coat, or the same hat in the same colour', () => {
    expect(new Set(BOT_OUTFITS.map((o) => o.coat)).size).toBe(BOT_OUTFITS.length)
    expect(new Set(BOT_OUTFITS.map((o) => `${o.hat} ${o.hatColor}`)).size).toBe(BOT_OUTFITS.length)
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
