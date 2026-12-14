import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SAMPLE } from './sfx'

describe('recorded sounds', () => {
  it('has a file for every sample, since a missing one only fails silently', () => {
    const files = Object.values(SAMPLE).flatMap((spec) => spec[0])
    expect(files.filter((f) => !existsSync(`public/sounds/${f}.ogg`))).toEqual([])
  })
})
