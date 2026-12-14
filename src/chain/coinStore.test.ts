import { describe, expect, test } from 'vitest'
import { visibleCoins } from './coinStore'

describe('GULCH total in the top bar', () => {
  const saved = { handle: '0xab', value: 48 }
  test('shows the number only while the chain still holds that same balance', () => {
    expect(visibleCoins(saved, '0xab')).toBe(48)
    expect(visibleCoins(saved, '0xcd')).toBeNull()
  })
  test('is locked when nothing was decrypted', () => {
    expect(visibleCoins(null, '0xab')).toBeNull()
  })
})
