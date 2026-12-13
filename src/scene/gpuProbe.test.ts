import { expect, it, vi } from 'vitest'
import { gpuName } from './atmosphereConfig'

it('shares one temporary GPU probe and releases its context', () => {
  const loseContext = vi.fn()
  const getContext = vi.fn(() => ({
    getExtension: (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : null,
    getParameter: () => 'Test renderer',
  }))
  vi.stubGlobal('document', { createElement: () => ({ getContext }) })
  try {
    expect(gpuName()).toBe('Test renderer')
    expect(gpuName()).toBe('Test renderer')
    expect(getContext).toHaveBeenCalledTimes(1)
    expect(loseContext).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})
