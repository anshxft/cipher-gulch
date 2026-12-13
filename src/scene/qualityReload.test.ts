import { describe, expect, it } from 'vitest'
import { needsReload } from './atmosphereConfig'

describe('changing the quality setting', () => {
  it('asks for a reload only when textures or shadow maps were built differently', () => {
    expect(needsReload('high', 'high')).toBe(false)
    expect(needsReload('medium', 'low')).toBe(true) // low builds a smaller shadow map and no antialiasing
    expect(needsReload('high', 'medium')).toBe(true) // full textures to light ones
    expect(needsReload('low', 'high')).toBe(true)
    expect(needsReload('high', 'ultra')).toBe(true) // bigger shadow map
  })
})
